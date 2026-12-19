import { describe, expect, it } from 'vitest'
import { canUseListingKind, eligibilityForAge, parseAge } from '../eligibility'

describe('job eligibility', () => {
  it('accepts whole ages in range', () => {
    expect(parseAge(12)).toBe(12)
    expect(parseAge('18')).toBe(18)
    expect(parseAge(9)).toBeNull()
    expect(parseAge(12.5)).toBeNull()
  })

  it('keeps jobs and internships closed at age 11', () => {
    expect(eligibilityForAge(11)).toMatchObject({ ok: false, reason: 'too_young', canJob: false, canInternship: false })
    expect(canUseListingKind(11, 'job')).toBe(false)
    expect(canUseListingKind(11, 'internship')).toBe(false)
  })

  it.each([12, 13, 17, 18])('opens jobs and internships at age %i', (age) => {
    expect(eligibilityForAge(age)).toMatchObject({ ok: true, canJob: true, canInternship: true })
    expect(canUseListingKind(age, 'job')).toBe(true)
    expect(canUseListingKind(age, 'internship')).toBe(true)
  })

  it('requires a saved age', () => {
    expect(eligibilityForAge(undefined)).toMatchObject({ ok: false, reason: 'missing' })
  })
})
