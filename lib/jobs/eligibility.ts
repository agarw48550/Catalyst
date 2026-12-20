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

/** Compute whole years from an ISO `YYYY-MM-DD` date of birth. */
export function ageFromDateOfBirth(value: unknown, now = new Date()): number | null {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const birth = new Date(year, month - 1, day)
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) {
    return null
  }
  if (birth.getTime() > now.getTime()) return null
  let age = now.getFullYear() - year
  const beforeBirthday =
    now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day)
  if (beforeBirthday) age -= 1
  return parseAge(age)
}

export function dateOfBirthFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== 'object') return null
  const value = (metadata as { dateOfBirth?: unknown }).dateOfBirth
  if (typeof value !== 'string') return null
  return ageFromDateOfBirth(value) != null ? value.trim() : null
}

/** Prefer DOB-derived age when present; fall back to self-reported integer age. */
export function ageFromMetadata(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object') return null
  const meta = metadata as { age?: unknown; dateOfBirth?: unknown }
  const fromDob = ageFromDateOfBirth(meta.dateOfBirth)
  if (fromDob != null) return fromDob
  return parseAge(meta.age)
}

export function isAdultAge(age: number | null | undefined): boolean {
  return typeof age === 'number' && age >= 18
}
