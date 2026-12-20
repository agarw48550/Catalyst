import { describe, expect, it } from 'vitest'
import {
  ageFromDateOfBirth,
  ageFromMetadata,
  canUseListingKind,
  eligibilityForAge,
  isAdultAge,
  parseAge,
} from '../eligibility'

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

  it.each([12, 13, 16, 17, 18])('opens jobs and internships at age %i', (age) => {
    expect(eligibilityForAge(age)).toMatchObject({ ok: true, canJob: true, canInternship: true })
    expect(canUseListingKind(age, 'job')).toBe(true)
    expect(canUseListingKind(age, 'internship')).toBe(true)
  })

  it('allows age-16 reach-out / listing kinds when passed a number or Eligibility object', () => {
    const eligibility = eligibilityForAge(16)
    expect(eligibility.ok).toBe(true)
    expect(canUseListingKind(16, 'internship')).toBe(true)
    expect(canUseListingKind(16, 'job')).toBe(true)
    // Outreach previously passed the Eligibility object by mistake; both forms must work.
    expect(canUseListingKind(eligibility, 'internship')).toBe(true)
    expect(canUseListingKind(eligibility, 'job')).toBe(true)
  })

  it('requires a saved age', () => {
    expect(eligibilityForAge(undefined)).toMatchObject({ ok: false, reason: 'missing' })
  })

  it('derives age from date of birth and prefers DOB over stored age', () => {
    const now = new Date('2026-12-20T00:00:00.000Z')
    expect(ageFromDateOfBirth('2010-06-15', now)).toBe(16)
    expect(ageFromDateOfBirth('2008-12-21', now)).toBe(17)
    expect(ageFromDateOfBirth('2008-12-20', now)).toBe(18)
    expect(ageFromDateOfBirth('not-a-date', now)).toBeNull()
    expect(ageFromMetadata({ age: 22, dateOfBirth: '2010-01-01' })).toBe(
      ageFromDateOfBirth('2010-01-01')
    )
    expect(ageFromMetadata({ age: 22 })).toBe(22)
    expect(isAdultAge(18)).toBe(true)
    expect(isAdultAge(17)).toBe(false)
  })
})
