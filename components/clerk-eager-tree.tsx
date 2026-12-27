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

/** App-route Clerk tree — loaded only when pathNeedsEagerClerk. */
export default function ClerkEagerTree({ children }: { children: ReactNode }) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return children
  }

  return (
    <ClerkProvider {...CLERK_PROVIDER_PROPS}>
      <ClearLocalOnSignOut />
      {children}
    </ClerkProvider>
  )
}
