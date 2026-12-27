/**
 * Server-side admin access for Catalyst.
 *
 * Primary grant: Clerk publicMetadata.role === "admin" (Backend API / Dashboard only).
 * Fallback: ADMIN_EMAILS allowlist, and only when the matching Clerk email is verified.
 * Never trust client-supplied roles, unsafeMetadata, or unverified emails.
 */

import { auth, clerkClient } from '@clerk/nextjs/server'
import { e2eAuthBypassEnabled } from '@/lib/security/is-production'

export const ADMIN_ROLE = 'admin'

export type AdminClerkUser = {
  id?: string | null
  publicMetadata?: unknown
  primaryEmailAddressId?: string | null
  emailAddresses?: Array<{
    id?: string | null
    emailAddress?: string | null
    verification?: { status?: string | null } | null
  }> | null
}

export type AdminGrantVia = 'role' | 'allowlist'

export type AdminAccess =
  | { ok: true; userId: string; via: AdminGrantVia }
  | { ok: false; reason: 'unauthenticated' | 'forbidden' }

export function parseAdminEmailAllowlist(raw: string | undefined | null): Set<string> {
  const emails = new Set<string>()
  if (!raw) return emails
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase()
    if (email.includes('@')) emails.add(email)
  }
  return emails
}

export function hasAdminRole(publicMetadata: unknown): boolean {
  if (!publicMetadata || typeof publicMetadata !== 'object') return false
  return (publicMetadata as { role?: unknown }).role === ADMIN_ROLE
}

export function verifiedEmailsFromClerkUser(user: AdminClerkUser | null | undefined): string[] {
  if (!user?.emailAddresses?.length) return []
  const emails: string[] = []
  for (const entry of user.emailAddresses) {
    const email = entry.emailAddress?.trim().toLowerCase()
    if (!email) continue
    if (entry.verification?.status !== 'verified') continue
    emails.push(email)
  }
  return emails
}

export function isAllowlistedAdminEmail(
  user: AdminClerkUser | null | undefined,
  allowlist: Set<string> = parseAdminEmailAllowlist(process.env.ADMIN_EMAILS),
): boolean {
  if (allowlist.size === 0) return false
  return verifiedEmailsFromClerkUser(user).some((email) => allowlist.has(email))
}

export function adminGrantForUser(
  user: AdminClerkUser | null | undefined,
  allowlist: Set<string> = parseAdminEmailAllowlist(process.env.ADMIN_EMAILS),
): AdminGrantVia | null {
  if (!user) return null
  if (hasAdminRole(user.publicMetadata)) return 'role'
  if (isAllowlistedAdminEmail(user, allowlist)) return 'allowlist'
  return null
}

export function isAdminClerkUser(
  user: AdminClerkUser | null | undefined,
  allowlist?: Set<string>,
): boolean {
  return adminGrantForUser(user, allowlist) !== null
}

/**
 * Resolve whether the current request is an admin.
 * Loads the Clerk user on the server; does not read role from the client session.
 */
export async function getAdminAccess(): Promise<AdminAccess> {
  if (e2eAuthBypassEnabled()) {
    return { ok: false, reason: 'forbidden' }
  }

  const { userId } = await auth()
  if (!userId) return { ok: false, reason: 'unauthenticated' }

  try {
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const via = adminGrantForUser(user)
    if (!via) return { ok: false, reason: 'forbidden' }
    return { ok: true, userId, via }
  } catch (error) {
    console.error('[admin] failed to load Clerk user for access check', error instanceof Error ? error.message : error)
    return { ok: false, reason: 'forbidden' }
  }
}
