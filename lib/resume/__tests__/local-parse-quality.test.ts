import { describe, expect, it } from 'vitest'
import { assessLocalResumeParse, countMixedColumnLines } from '@/lib/resume/local-parse-quality'
import { mergeLocalNameIntoMineruText } from '@/lib/resume/merge-mineru-local'

const GOOD = `Priya Shah
priya.shah@example.com
EXPERIENCE
Software Intern — Campus Lab
SKILLS
Python, Figma, HTML`

const MIXED = `CONTACT Priya Shah
priya.shah@example.com Student builder
+91 98765 43210 EXPERIENCE
New Delhi Software Intern — Campus Lab
SKILLS June 2025 – August 2025
Python - Built a club website used by 200 students
Figma - Wrote Python scripts to clean attendance sheets
Public speaking EDUCATION
HTML Delhi Public School, Class 12 Science, 2026
LANGUAGES PROJECTS`

describe('assessLocalResumeParse', () => {
  it('accepts a clean single-column extract', () => {
    expect(assessLocalResumeParse(GOOD).poor).toBe(false)
  })

  it('flags scanned or empty extracts', () => {
    expect(assessLocalResumeParse('').reasons).toContain('little-text')
  })

  it('flags mixed-column lines', () => {
    expect(countMixedColumnLines(MIXED)).toBeGreaterThanOrEqual(2)
    expect(assessLocalResumeParse(MIXED).reasons).toContain('mixed-columns')
  })

  it('flags structuring that finds no jobs or skills', () => {
    expect(assessLocalResumeParse('Jane Doe\nSoftware Engineer with five years of experience.').reasons).toContain(
      'no-jobs-or-skills',
    )
  })
})

describe('mergeLocalNameIntoMineruText', () => {
  it('restores a Canva header name that MinerU dropped', () => {
    const merged = mergeLocalNameIntoMineruText(
      'EXPERIENCE\nIntern — Campus Lab\nSKILLS\nPython Figma HTML',
      'Priya Shah\nStudent | Designer | Builder\nEXPERIENCE\nIntern — Campus Lab',
    )
    expect(merged.startsWith('Priya Shah')).toBe(true)
    expect(merged).toContain('Campus Lab')
  })
})
