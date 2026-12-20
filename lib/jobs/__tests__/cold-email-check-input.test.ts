import { describe, expect, it } from 'vitest'
import { parseColdEmailCheckBody } from '../cold-email-check-input'

describe('cold email check input', () => {
  it('accepts nullish company, subject, body, and interests from blank drafts', () => {
    const parsed = parseColdEmailCheckBody({
      company: null,
      subject: null,
      body: null,
      interests: null,
      resumeAttached: null,
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.company).toBe('New draft')
    expect(parsed.data.subject).toBe('')
    expect(parsed.data.body).toBe('')
    expect(parsed.data.interests).toBeUndefined()
    expect(parsed.data.resumeAttached).toBe(false)
  })

  it('keeps real company and interests when provided', () => {
    const parsed = parseColdEmailCheckBody({
      company: '  DesignCo  ',
      subject: 'Work attachment',
      body: 'Hello',
      interests: 'design',
      resumeAttached: true,
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.company).toBe('DesignCo')
    expect(parsed.data.interests).toBe('design')
    expect(parsed.data.resumeAttached).toBe(true)
  })
})
