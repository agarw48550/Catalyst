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
  unverified_fields?: readonly string[] | null
  missing_fields?: readonly string[] | null
  username?: string | null
  firstName?: string | null
  lastName?: string | null
  emailAddress?: string | null
  phoneNumber?: string | null
  createdSessionId?: string | null
  legalAcceptedAt?: number | null
  verifications?: {
    emailAddress?: EmailVerificationLike | null
  } | null
}

export interface SignUpFieldSnapshot {
  status: string | null
  missingFields: string[]
  unverifiedFields: string[]
  username: string | null
  firstName: string | null
  lastName: string | null
  createdSessionId: string | null
  id: string | null
}

export interface SignUpUpdatePayload {
  username?: string
  firstName?: string
  lastName?: string
  password?: string
  emailAddress?: string
  phoneNumber?: string
  legalAccepted?: boolean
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
  return unverifiedSignUpFields(signUp).includes('email_address')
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

export function normalizeSignUpField(field: string): string {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/-/g, '_')
    .toLowerCase()
}

function uniqueFields(fields: readonly string[]): string[] {
  return [...new Set(fields.map(normalizeSignUpField).filter(Boolean))]
}

export function missingSignUpFields(signUp: SignUpLike | null | undefined): string[] {
  if (!signUp) return []
  return uniqueFields([...(signUp.missingFields ?? []), ...(signUp.missing_fields ?? [])])
}

export function unverifiedSignUpFields(signUp: SignUpLike | null | undefined): string[] {
  if (!signUp) return []
  return uniqueFields([...(signUp.unverifiedFields ?? []), ...(signUp.unverified_fields ?? [])])
}

export function mergeSignUpSnapshots(snapshots: Array<SignUpLike | null | undefined>): SignUpFieldSnapshot {
  const present = snapshots.filter((item): item is SignUpLike => Boolean(item))
  const missingFields = uniqueFields(present.flatMap((item) => missingSignUpFields(item)))
  const unverifiedFields = uniqueFields(present.flatMap((item) => unverifiedSignUpFields(item)))
  const complete = present.some((item) => item.status === 'complete')
  return {
    status: complete ? 'complete' : present.find((item) => item.status)?.status ?? null,
    missingFields: complete ? [] : missingFields,
    unverifiedFields: complete ? [] : unverifiedFields,
    username: present.map((item) => item.username).find((value) => Boolean(value)) ?? null,
    firstName: present.map((item) => item.firstName).find((value) => Boolean(value)) ?? null,
    lastName: present.map((item) => item.lastName).find((value) => Boolean(value)) ?? null,
    createdSessionId: present.map((item) => item.createdSessionId).find((value) => Boolean(value)) ?? null,
    id: present.map((item) => item.id).find((value) => Boolean(value)) ?? null,
  }
}

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const [firstName, ...rest] = fullName.trim().split(/\s+/).filter(Boolean)
  return {
    firstName: firstName || '',
    lastName: rest.join(' ') || firstName || '',
  }
}

export function needsUsername(signUp: SignUpLike | null | undefined): boolean {
  return missingSignUpFields(signUp).includes('username')
}

export function buildMissingSignUpUpdate(
  missingFields: readonly string[],
  values: {
    email: string
    password: string
    fullName: string
    username: string
    phoneNumber?: string
    legalAccepted?: boolean
  }
): SignUpUpdatePayload {
  const names = splitFullName(values.fullName)
  const update: SignUpUpdatePayload = {}
  for (const field of uniqueFields(missingFields)) {
    if (field === 'username' && values.username) update.username = values.username
    if (field === 'first_name' && names.firstName) update.firstName = names.firstName
    if (field === 'last_name' && names.lastName) update.lastName = names.lastName
    if (field === 'password' && values.password) update.password = values.password
    if (field === 'email_address' && values.email) update.emailAddress = values.email
    if (field === 'phone_number' && values.phoneNumber) update.phoneNumber = values.phoneNumber
    if (field === 'legal_accepted' && values.legalAccepted) update.legalAccepted = true
  }
  return update
}

export function leftoverInteractiveSignUpFields(missingFields: readonly string[]): {
  legal: boolean
  phone: boolean
} {
  const fields = uniqueFields(missingFields)
  return {
    legal: fields.includes('legal_accepted'),
    phone: fields.includes('phone_number'),
  }
}

export function classifyVerificationError(error: unknown): 'incorrect' | 'expired' | 'other' {
  const haystack = `${clerkErrorCode(error)} ${clerkErrorText(error)}`.toLowerCase()
  if (/expir/.test(haystack)) return 'expired'
  if (/incorrect|invalid.?code|form_code|verification_failed|is incorrect/.test(haystack)) return 'incorrect'
  return 'other'
}
