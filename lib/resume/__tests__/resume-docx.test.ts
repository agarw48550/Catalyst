import { describe, expect, it } from 'vitest'
import { generateResumeDocx } from '@/lib/resume-docx'

describe('generateResumeDocx', () => {
  it('builds a zip that contains word/document.xml with the resume text', () => {
    const bytes = generateResumeDocx('Ada Lovelace\nAnalyst\n')
    expect(bytes.byteLength).toBeGreaterThan(100)
    // Local file header signature PK\x03\x04
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)
    const asLatin = Buffer.from(bytes).toString('latin1')
    expect(asLatin).toContain('word/document.xml')
    expect(asLatin).toContain('Ada Lovelace')
  })
})
