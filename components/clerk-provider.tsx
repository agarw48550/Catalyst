'use client'

import { ClerkProvider } from '@clerk/nextjs'
import type { ReactNode } from 'react'

/** Clerk only mounts under authenticated / auth route layouts — not on marketing. */
export function AppClerkProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      signInUrl="/auth/login"
      signUpUrl="/auth/signup"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
    >
      {children}
    </ClerkProvider>
  )
}
