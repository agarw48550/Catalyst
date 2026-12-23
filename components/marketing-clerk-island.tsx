'use client'

import { ClerkProvider } from '@clerk/nextjs'
import type { ReactNode } from 'react'

const CLERK_PROVIDER_PROPS = {
  signInUrl: '/auth/login',
  signUpUrl: '/auth/signup',
  signInFallbackRedirectUrl: '/dashboard',
  signUpFallbackRedirectUrl: '/dashboard',
} as const

/**
 * ClerkProvider scoped to marketing auth islands — never wraps page content,
 * so Login/Search cannot remount the board.
 */
export default function MarketingClerkIslandInner({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider {...CLERK_PROVIDER_PROPS} prefetchUI={false}>
      {children}
    </ClerkProvider>
  )
}
