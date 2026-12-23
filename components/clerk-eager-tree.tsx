'use client'

import { ClerkProvider } from '@clerk/nextjs'
import type { ReactNode } from 'react'

const CLERK_PROVIDER_PROPS = {
  signInUrl: '/auth/login',
  signUpUrl: '/auth/signup',
  signInFallbackRedirectUrl: '/dashboard',
  signUpFallbackRedirectUrl: '/dashboard',
} as const

/** App-route Clerk tree — loaded only when pathNeedsEagerClerk. */
export default function ClerkEagerTree({ children }: { children: ReactNode }) {
  return <ClerkProvider {...CLERK_PROVIDER_PROPS}>{children}</ClerkProvider>
}
