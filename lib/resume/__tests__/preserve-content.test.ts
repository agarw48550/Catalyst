import { describe, expect, it } from 'vitest'
import {
  extractPreserveLines,
  findMissingPreserveLines,
  mergeMissingResumeContent,
  resumeContentComplete,
} from '@/lib/resume/preserve-content'

const teenResume = `Aanya Mehta
aanya@school.edu
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
• School robotics club website — HTML, CSS, JavaScript
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript, Figma, Arduino`

describe('resume content preservation', () => {
  it('extracts section headings and bullets to preserve', () => {
    const lines = extractPreserveLines(teenResume)
    expect(lines.some((line) => /education/i.test(line))).toBe(true)
    expect(lines.some((line) => /robotics club website/i.test(line))).toBe(true)
    expect(lines.some((line) => /Mentored two classmates/i.test(line))).toBe(true)
  })

  it('detects dropped website, Arduino, and mentoring content', () => {
    const shrunk = `Aanya Mehta
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
• Designed the layout in Figma
• Arduino
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    const missing = findMissingPreserveLines(teenResume, shrunk)
    expect(missing.some((line) => /robotics club website/i.test(line))).toBe(true)
    expect(missing.some((line) => /Mentored two classmates/i.test(line))).toBe(true)
    expect(resumeContentComplete(teenResume, shrunk)).toBe(false)
  })

  it('re-inserts missing bullets into their original section', () => {
    const shrunk = `Aanya Mehta
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
• Designed the layout in Figma
• Arduino
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    const merged = mergeMissingResumeContent(teenResume, shrunk)
    expect(merged).toMatch(/robotics club website/i)
    expect(merged).toMatch(/Mentored two classmates/i)
    expect(resumeContentComplete(teenResume, merged)).toBe(true)

    const projectsIdx = merged.indexOf('Projects')
    const skillsIdx = merged.indexOf('Skills')
    const roboticsIdx = merged.search(/robotics club website/i)
    const mentoredIdx = merged.search(/Mentored two classmates/i)
    expect(projectsIdx).toBeGreaterThanOrEqual(0)
    expect(skillsIdx).toBeGreaterThan(projectsIdx)
    expect(roboticsIdx).toBeGreaterThan(projectsIdx)
    expect(roboticsIdx).toBeLessThan(skillsIdx)
    expect(mentoredIdx).toBeGreaterThan(projectsIdx)
    expect(mentoredIdx).toBeLessThan(skillsIdx)
  })

  it('passes when every preserve line is still covered after rephrase', () => {
    const tailored = `Aanya Mehta
aanya@school.edu
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
• Built the school robotics club website using HTML, CSS, and JavaScript
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    expect(findMissingPreserveLines(teenResume, tailored)).toEqual([])
    expect(resumeContentComplete(teenResume, tailored)).toBe(true)
  })
})
