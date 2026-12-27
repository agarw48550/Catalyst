import { afterEach, describe, expect, it } from 'vitest'
import {
  adminGrantForUser,
  hasAdminRole,
  isAdminClerkUser,
  isAllowlistedAdminEmail,
  parseAdminEmailAllowlist,
  verifiedEmailsFromClerkUser,
} from '../admin'

const verifiedUser = {
  publicMetadata: { age: 17 },
  primaryEmailAddressId: 'email_1',
  emailAddresses: [
    {
      id: 'email_1',
      emailAddress: 'Admin.User@Example.com',
      verification: { status: 'verified' },
    },
  ],
}

afterEach(() => {
  delete process.env.ADMIN_EMAILS
})

describe('admin role checks', () => {
  it('accepts only publicMetadata.role === admin', () => {
    expect(hasAdminRole({ role: 'admin' })).toBe(true)
    expect(hasAdminRole({ role: 'Admin' })).toBe(false)
    expect(hasAdminRole({ role: true })).toBe(false)
    expect(hasAdminRole({ age: 17 })).toBe(false)
    expect(hasAdminRole(null)).toBe(false)
  })

  it('does not treat unsafe or client-looking metadata as a role grant', () => {
    expect(
      isAdminClerkUser({
        publicMetadata: { age: 21 },
        emailAddresses: [],
      }),
    ).toBe(false)
  })

  it('grants access from Clerk publicMetadata.role', () => {
    expect(adminGrantForUser({ publicMetadata: { role: 'admin' } })).toBe('role')
  })
})

describe('ADMIN_EMAILS fallback', () => {
  it('parses a comma-separated allowlist case-insensitively', () => {
    expect(Array.from(parseAdminEmailAllowlist(' Ayaan@Example.com, other@example.com '))).toEqual([
      'ayaan@example.com',
      'other@example.com',
    ])
  })

  it('allows a verified allowlisted email', () => {
    process.env.ADMIN_EMAILS = 'admin.user@example.com'
    expect(isAllowlistedAdminEmail(verifiedUser)).toBe(true)
    expect(adminGrantForUser(verifiedUser)).toBe('allowlist')
  })

  it('rejects an allowlisted email that is not verified', () => {
    process.env.ADMIN_EMAILS = 'admin.user@example.com'
    const unverified = {
      ...verifiedUser,
      emailAddresses: [
        {
          id: 'email_1',
          emailAddress: 'admin.user@example.com',
          verification: { status: 'unverified' },
        },
      ],
    }
    expect(verifiedEmailsFromClerkUser(unverified)).toEqual([])
    expect(isAllowlistedAdminEmail(unverified)).toBe(false)
    expect(isAdminClerkUser(unverified)).toBe(false)
  })

  it('does nothing when ADMIN_EMAILS is unset', () => {
    delete process.env.ADMIN_EMAILS
    expect(isAllowlistedAdminEmail(verifiedUser)).toBe(false)
    expect(isAdminClerkUser(verifiedUser)).toBe(false)
  })
})
