import { describe, expect, it } from 'vitest'
import { joinPdfPageTexts } from '@/lib/resume/join-pdf-pages'

describe('joinPdfPageTexts', () => {
  it('joins pages with blank lines and keeps in-page newlines', () => {
    expect(joinPdfPageTexts(['Name\nTitle', 'Skills\n- Design'])).toBe(
      'Name\nTitle\n\nSkills\n- Design'
    )
  })

  it('accepts a single string page without collapsing whitespace', () => {
    expect(joinPdfPageTexts('Line one\nLine two')).toBe('Line one\nLine two')
  })
})
