export interface EmailVerificationLike {
  status?: string | null
  strategy?: string | null
  nextAction?: string | null
}

export interface SignUpLike {
  id?: string
  status?: string | null
  unverifiedFields?: readonly string[] | null
  missingFields?: readonly string[] | null
  verifications?: {
    emailAddress?: EmailVerificationLike | null
  } | null
}

export function clerkErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return ''
  const record = error as {
    code?: unknown
    errors?: Array<{ code?: unknown; message?: unknown; longMessage?: unknown }>
    message?: unknown
  }
  const nested = record.errors?.[0]?.code
  if (typeof nested === 'string' && nested) return nested
  if (typeof record.code === 'string' && record.code) return record.code
  return ''
}

export function clerkErrorText(error: unknown): string {
  if (!error || typeof error !== 'object') return ''
  const record = error as {
    message?: unknown
    longMessage?: unknown
    errors?: Array<{ message?: unknown; longMessage?: unknown }>
  }
  const nested = record.errors?.[0]
  const parts = [nested?.longMessage, nested?.message, record.longMessage, record.message]
  return parts.filter((part): part is string => typeof part === 'string' && part.trim().length > 0).join(' ')
}

/** Email still needs a one-time code after password sign-up. */
export function needsEmailVerification(signUp: SignUpLike | null | undefined): boolean {
  if (!signUp) return false
  if (signUp.status === 'complete') return false
  const unverified = signUp.unverifiedFields ?? []
  return unverified.includes('email_address')
}

/**
 * Clerk invalidates the previous inbox code when prepare/send runs again.
 * Only send when this sign-up has not already prepared an email-code verification.
 */
export function shouldSendEmailCode(signUp: SignUpLike | null | undefined): boolean {
  if (!needsEmailVerification(signUp)) return false
  const verification = signUp?.verifications?.emailAddress
  if (!verification) return true
  if (verification.status === 'verified') return false
  // Clerk sets nextAction to needs_attempt once a code is already in the inbox.
  if (verification.nextAction === 'needs_attempt') return false
  return verification.strategy !== 'email_code' || verification.status == null
}

const USERNAME_MIN = 4
const USERNAME_MAX = 64

/** Clerk on this instance requires a username of 4–64 letters, numbers, or underscores. */
export function usernameFromEmail(email: string, attempt = 0): string {
  const local = email.split('@')[0] || 'user'
  let base = local.toLowerCase().replace(/[^a-z0-9_]/g, '')
  if (!/[a-z]/.test(base)) base = `user${base}`
  if (base.length < USERNAME_MIN) base = `${base}user`.slice(0, USERNAME_MIN)
  base = base.slice(0, USERNAME_MAX)
  if (attempt <= 0) return base
  const suffix = String(attempt + 1)
  return `${base.slice(0, USERNAME_MAX - suffix.length)}${suffix}`
}

export function needsUsername(signUp: SignUpLike | null | undefined): boolean {
  return Boolean(signUp?.missingFields?.includes('username'))
}

export function classifyVerificationError(error: unknown): 'incorrect' | 'expired' | 'other' {
  const haystack = `${clerkErrorCode(error)} ${clerkErrorText(error)}`.toLowerCase()
  if (/expir/.test(haystack)) return 'expired'
  if (/incorrect|invalid.?code|form_code|verification_failed|is incorrect/.test(haystack)) return 'incorrect'
  return 'other'
}
