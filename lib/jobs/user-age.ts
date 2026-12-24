import { ageFromMetadata, dateOfBirthFromMetadata, type Eligibility, eligibilityForAge } from '@/lib/jobs/eligibility'

type ClerkLikeUser = {
  publicMetadata?: unknown
  privateMetadata?: unknown
}

/**
 * Prefer DOB from privateMetadata (current), then publicMetadata (legacy).
 * Age integer stays on publicMetadata for UI eligibility hints.
 */
export function userAgeFromClerkUser(user: ClerkLikeUser | null | undefined): number | null {
  if (!user) return null
  const privateDob = dateOfBirthFromMetadata(user.privateMetadata)
  if (privateDob) {
    return ageFromMetadata({ dateOfBirth: privateDob, age: (user.publicMetadata as { age?: unknown } | undefined)?.age })
  }
  return ageFromMetadata(user.publicMetadata)
}

export function userDobFromClerkUser(user: ClerkLikeUser | null | undefined): string | null {
  if (!user) return null
  return dateOfBirthFromMetadata(user.privateMetadata) || dateOfBirthFromMetadata(user.publicMetadata)
}

export function userEligibilityFromClerkUser(user: ClerkLikeUser | null | undefined): Eligibility {
  return eligibilityForAge(userAgeFromClerkUser(user))
}
