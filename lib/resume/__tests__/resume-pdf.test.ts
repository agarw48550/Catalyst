import { describe, expect, it } from 'vitest'
import { generateResumePdfBytes, resumePdfBlob } from '@/lib/resume-pdf'

describe('resume PDF download bytes', () => {
  it('builds a PDF that keeps line breaks from the resume text', () => {
    const text = 'Jane Doe\nEXPERIENCE\n- Intern at Acme\n\nEDUCATION\n- Secondary 4'
    const bytes = generateResumePdfBytes(text)
    const asString = new TextDecoder().decode(bytes)

    expect(asString.startsWith('%PDF-1.4')).toBe(true)
    expect(asString).toContain('Jane Doe')
    expect(asString).toContain('EXPERIENCE')
    expect(asString).toContain('Secondary 4')
    expect(asString).toContain('%%EOF')
  })

  it('returns an application/pdf blob for browser download', () => {
    const blob = resumePdfBlob('A\nB')
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(50)
  })
})
