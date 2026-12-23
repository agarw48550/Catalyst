import { describe, expect, it } from 'vitest'

import { parseStructuredResume } from '@/lib/resume/parse-structured'

const SAMPLE = `ANANYA RAO
ananya@example.com | +91 98765 43210 | Bengaluru

PROFESSIONAL SUMMARY
Product designer focused on accessible fintech experiences.

EXPERIENCE
Senior Product Designer — Acme Fintech
January 2022 – Present
• Led checkout redesign for 12 enterprise teams

EDUCATION
B.Des. Interaction Design — National Institute of Design
2019

SKILLS
Figma, User research, Prototyping
`

describe('parseStructuredResume', () => {
  it('maps headings into builder fields', () => {
    const data = parseStructuredResume(SAMPLE)

    expect(data.contact.fullName).toBe('ANANYA RAO')
    expect(data.contact.email).toBe('ananya@example.com')
    expect(data.contact.phone).toContain('+91')
    expect(data.summary).toContain('accessible fintech')
    expect(data.experience).toHaveLength(1)
    expect(data.experience[0].jobTitle).toContain('Senior Product Designer')
    expect(data.experience[0].company).toContain('Acme Fintech')
    expect(data.education[0].qualification).toContain('B.Des')
    expect(data.skills).toEqual(expect.arrayContaining(['Figma', 'User research', 'Prototyping']))
  })

  it('returns empty experience for prose without headings', () => {
    const data = parseStructuredResume('Just a single paragraph with no sections.')
    expect(data.experience).toEqual([])
    expect(data.education).toHaveLength(1)
  })
})