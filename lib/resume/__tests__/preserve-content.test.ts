import { describe, expect, it } from 'vitest'
import {
  bestLineCoverage,
  extractPreserveLines,
  findMissingPreserveLines,
  mergeMissingResumeContent,
  resumeContentComplete,
  restoreSectionOrder,
} from '@/lib/resume/preserve-content'

const teenWebsiteBullet =
  '• School robotics club website — HTML, CSS, JavaScript — wrote the pages by hand, and fixed layout bugs on phones.'

const teenResume = `Aanya Mehta
aanya@school.edu
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
${teenWebsiteBullet}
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
• Built the school robotics club website with HTML, CSS, and JavaScript, wrote the pages by hand, and fixed layout bugs on phones
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    expect(findMissingPreserveLines(teenResume, tailored)).toEqual([])
    expect(resumeContentComplete(teenResume, tailored)).toBe(true)
  })

  it('treats the truncated teen website bullet as dropped even when heading tokens remain', () => {
    const damaged = `Aanya Mehta
aanya@school.edu
Education
IB Diploma (2025–2027, expected), HL Physics
Projects
School robotics club website — HTML, CSS, JavaScript
• …wrote the pages by hand, and fixed layout bugs on phones.
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    expect(bestLineCoverage(damaged, teenWebsiteBullet)).toBeLessThan(0.6)
    const missing = findMissingPreserveLines(teenResume, damaged)
    expect(missing.some((line) => /wrote the pages by hand/i.test(line))).toBe(true)

    const merged = mergeMissingResumeContent(teenResume, damaged)
    expect(merged).toMatch(/School robotics club website — HTML, CSS, JavaScript — wrote the pages by hand/i)
    expect(resumeContentComplete(teenResume, merged)).toBe(true)
  })

  it('restores original section order when Skills is moved above Projects', () => {
    const reordered = `Aanya Mehta
aanya@school.edu
Education
IB Diploma (2025–2027, expected), HL Physics
Skills
HTML, CSS, JavaScript, Figma, Arduino
Projects
${teenWebsiteBullet}
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics`

    const fixed = restoreSectionOrder(teenResume, reordered)
    expect(fixed.indexOf('Projects')).toBeLessThan(fixed.indexOf('Skills'))
  })
})
