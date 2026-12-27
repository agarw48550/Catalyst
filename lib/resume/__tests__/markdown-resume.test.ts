import { describe, expect, it } from 'vitest'
import { markdownToResumeText } from '@/lib/resume/markdown-resume'
import { parseStructuredResume } from '@/lib/resume/parse-structured'

const MARKDOWN = `# Priya Shah
priya@example.com | +91 98765 43210

## Professional Summary
Student builder focused on **accessible** tools.

## Experience
- Software Intern — Campus Lab
- Built a club website used by 200 students

## Skills
| Skill | Level |
| --- | --- |
| Python | Classroom |
| Figma | Projects |
`

describe('markdownToResumeText', () => {
  it('strips markdown so headings and bullets stay readable', () => {
    const text = markdownToResumeText(MARKDOWN)
    expect(text).toContain('Priya Shah')
    expect(text).toContain('Professional Summary')
    expect(text).toContain('accessible')
    expect(text).not.toContain('**')
    expect(text).not.toContain('##')
    expect(text).toContain('Python')
    expect(text).toContain('Figma')
  })

  it('feeds cleaned markdown into the resume structurer', () => {
    const structured = parseStructuredResume(markdownToResumeText(MARKDOWN))
    expect(structured.contact.fullName).toBe('Priya Shah')
    expect(structured.contact.email).toBe('priya@example.com')
    expect(structured.summary).toMatch(/accessible/)
    expect(structured.skills.join(' ')).toMatch(/Python/)
  })

  it('moves a later name to the top when MinerU starts with CONTACT', () => {
    const text = markdownToResumeText(`## CONTACT
priya@example.com

## SKILLS
Python
Figma

## Priya Shah
Student builder
`)
    expect(text.startsWith('Priya Shah')).toBe(true)
    const structured = parseStructuredResume(text)
    expect(structured.contact.fullName).toBe('Priya Shah')
    expect(structured.contact.email).toBe('priya@example.com')
    expect(structured.skills).toEqual(expect.arrayContaining(['Python', 'Figma']))
  })

  it('unescapes MinerU markdown bullets and sanitizes OCR email junk', () => {
    const text = markdownToResumeText(`# Priya Shah
priya.ramanathan內部@example.com

## Experience
\\- Built a club website
\\* Wrote attendance scripts
`)
    expect(text).toContain('- Built a club website')
    expect(text).toContain('- Wrote attendance scripts')
    expect(text).not.toContain('\\-')
    expect(text).toContain('priya.ramanathan@example.com')
    expect(text).not.toContain('內部')
  })
})
