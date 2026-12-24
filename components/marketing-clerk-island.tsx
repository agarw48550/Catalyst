'use client'

import { ClerkProvider } from '@clerk/nextjs'
import type { ReactNode } from 'react'
import { ClearLocalOnSignOut } from '@/components/clear-local-on-signout'

const CLERK_PROVIDER_PROPS = {
  signInUrl: '/auth/login',
  signUpUrl: '/auth/signup',
  signInFallbackRedirectUrl: '/dashboard',
  signUpFallbackRedirectUrl: '/dashboard',
} as const

/**
 * ClerkProvider scoped to marketing auth islands — never wraps page content,
 * so Login/Search cannot remount the board.
 *
 * Always allow UI components: signed-in visitors need UserButton, and this
 * island only mounts after a session cookie or auth CTA (`ready`).
 */
export default function MarketingClerkIslandInner({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider {...CLERK_PROVIDER_PROPS}>
      <ClearLocalOnSignOut />
      {children}
    </ClerkProvider>
  )
}
