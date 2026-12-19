import { describe, expect, it } from 'vitest'
import {
  buildMissingSignUpUpdate,
  classifyVerificationError,
  mergeSignUpSnapshots,
  needsEmailVerification,
  needsUsername,
  shouldSendEmailCode,
  splitFullName,
  usernameFromEmail,
} from '../signup-flow'

describe('signup email verification helpers', () => {
  it('treats missing_requirements with unverified email as needing a code', () => {
    expect(
      needsEmailVerification({
        status: 'missing_requirements',
        unverifiedFields: ['email_address'],
      })
    ).toBe(true)
  })

  it('does not send a second email code after Clerk already prepared one', () => {
    expect(
      shouldSendEmailCode({
        status: 'missing_requirements',
        unverifiedFields: ['email_address'],
        verifications: { emailAddress: { status: 'unverified', strategy: 'email_code' } },
      })
    ).toBe(false)
    expect(
      shouldSendEmailCode({
        status: 'missing_requirements',
        unverifiedFields: ['email_address'],
        verifications: { emailAddress: { status: 'unverified', strategy: 'email_code', nextAction: 'needs_attempt' } },
      })
    ).toBe(false)
  })

  it('builds a Clerk-safe username and notices when username is still required', () => {
    expect(usernameFromEmail('Aanya.Mehta+qa@example.com')).toBe('aanyamehtaqa')
    expect(usernameFromEmail('16@example.com')).toMatch(/[a-z]/)
    expect(usernameFromEmail('16@example.com').length).toBeGreaterThanOrEqual(4)
    expect(needsUsername({ missingFields: ['username'] })).toBe(true)
    expect(needsUsername({ missingFields: [] })).toBe(false)
  })

  it('sends the first email code when verification has not been prepared', () => {
    expect(
      shouldSendEmailCode({
        status: 'missing_requirements',
        unverifiedFields: ['email_address'],
        verifications: { emailAddress: { status: null, strategy: null } },
      })
    ).toBe(true)
  })

  it('fills every missing Clerk field from the collected sign-up values', () => {
    expect(splitFullName('Aanya Mehta')).toEqual({ firstName: 'Aanya', lastName: 'Mehta' })
    expect(
      buildMissingSignUpUpdate(['username', 'first_name', 'last_name', 'legal_accepted'], {
        email: 'aanya@example.com',
        password: 'password1',
        fullName: 'Aanya Mehta',
        username: 'aanya',
        legalAccepted: true,
      })
    ).toEqual({
      username: 'aanya',
      firstName: 'Aanya',
      lastName: 'Mehta',
      legalAccepted: true,
    })
  })

  it('treats a complete snapshot as finished even if another Clerk object is stale', () => {
    expect(
      mergeSignUpSnapshots([
        { status: 'missing_requirements', missingFields: ['username'] },
        { status: 'complete', createdSessionId: 'sess_1', missingFields: [] },
      ]).status
    ).toBe('complete')
  })

  it('classifies expired and incorrect Clerk code errors', () => {
    expect(classifyVerificationError({ errors: [{ code: 'verification_expired', message: 'expired' }] })).toBe(
      'expired'
    )
    expect(classifyVerificationError({ errors: [{ code: 'form_code_incorrect', message: 'Incorrect code' }] })).toBe(
      'incorrect'
    )
  })
})
