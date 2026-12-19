import { describe, expect, it } from 'vitest'
import { canUseListingKind, eligibilityForAge, parseAge } from '../eligibility'

describe('job eligibility', () => {
  it('accepts whole ages in range', () => {
    expect(parseAge(17)).toBe(17)
    expect(parseAge('18')).toBe(18)
    expect(parseAge(9)).toBeNull()
    expect(parseAge(17.5)).toBeNull()
  })

  it('blocks work search under 14 and jobs under 18', () => {
    expect(eligibilityForAge(13)).toMatchObject({ ok: false, reason: 'too_young' })
    expect(canUseListingKind(16, 'internship')).toBe(true)
    expect(canUseListingKind(16, 'job')).toBe(false)
    expect(canUseListingKind(18, 'job')).toBe(true)
  })

  it('requires a saved age', () => {
    expect(eligibilityForAge(undefined)).toMatchObject({ ok: false, reason: 'missing' })
  })
})
