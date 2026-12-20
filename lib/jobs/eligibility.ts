export const MIN_ACCOUNT_AGE = 10
export const MAX_ACCOUNT_AGE = 100
export const MIN_WORK_AGE = 12
export const MIN_JOB_AGE = 12

export type ListingKind = 'job' | 'internship'

export type Eligibility =
  | { ok: true; age: number; canInternship: boolean; canJob: boolean }
  | { ok: false; reason: 'missing' | 'invalid' | 'too_young'; age: number | null; canInternship: false; canJob: false }

export function parseAge(value: unknown): number | null {
  const age = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : NaN
  if (!Number.isInteger(age) || age < MIN_ACCOUNT_AGE || age > MAX_ACCOUNT_AGE) return null
  return age
}

export function eligibilityForAge(value: unknown): Eligibility {
  if (value == null || value === '') {
    return { ok: false, reason: 'missing', age: null, canInternship: false, canJob: false }
  }
  const age = parseAge(value)
  if (age == null) {
    return { ok: false, reason: 'invalid', age: null, canInternship: false, canJob: false }
  }
  if (age < MIN_WORK_AGE) {
    return { ok: false, reason: 'too_young', age, canInternship: false, canJob: false }
  }
  return {
    ok: true,
    age,
    canInternship: true,
    canJob: age >= MIN_JOB_AGE,
  }
}

function isEligibility(value: unknown): value is Eligibility {
  return Boolean(value && typeof value === 'object' && 'ok' in value && 'canJob' in value)
}

/** Accepts a raw age or an Eligibility object (avoids re-parsing objects as invalid ages). */
export function canUseListingKind(value: unknown, kind: ListingKind): boolean {
  const eligibility = isEligibility(value) ? value : eligibilityForAge(value)
  if (!eligibility.ok) return false
  return kind === 'job' ? eligibility.canJob : eligibility.canInternship
}

export function ageFromMetadata(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object') return null
  return parseAge((metadata as { age?: unknown }).age)
}
