import { describe, expect, it } from 'vitest'
import { sanitizeResumeContacts } from '@/lib/resume/sanitize-resume-contacts'
import { stripExtractPreamble } from '@/lib/resume/strip-extract-preamble'

describe('sanitizeResumeContacts', () => {
  it('strips stray CJK from emails and keeps a valid address', () => {
    expect(sanitizeResumeContacts('priya.ramanathan內部@example.com')).toBe('priya.ramanathan@example.com')
  })

  it('strips non-ASCII from URLs and leaves ordinary resume text alone', () => {
    const text = sanitizeResumeContacts('LinkedIn: https://linkedin.com/in/priya內部\nBuilt a club website')
    expect(text).toContain('https://linkedin.com/in/priya')
    expect(text).not.toContain('內部')
    expect(text).toContain('Built a club website')
  })
})

describe('stripExtractPreamble', () => {
  it('removes leaked vision-model reasoning before the resume', () => {
    const text = stripExtractPreamble(`* Input: An image of a resume
* The document contains contact details
Priya Shah
priya@example.com
EXPERIENCE
Intern`)
    expect(text.startsWith('Priya Shah')).toBe(true)
    expect(text).not.toMatch(/Input:/)
  })

  it('still strips a simple extracted-text preamble', () => {
    expect(stripExtractPreamble('Here is the extracted text:\nJane Doe\nEngineer')).toBe('Jane Doe\nEngineer')
  })
})
