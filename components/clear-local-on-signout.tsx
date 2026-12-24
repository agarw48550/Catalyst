'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect, useRef } from 'react'
import { clearColdEmailLocalDrafts } from '@/lib/jobs/cold-email'

/** Clears device-local cold-email drafts when the Clerk session ends. */
export function ClearLocalOnSignOut() {
  const { isLoaded, isSignedIn } = useAuth()
  const wasSignedIn = useRef(false)

  useEffect(() => {
    if (!isLoaded) return
    if (isSignedIn) {
      wasSignedIn.current = true
      return
    }
    if (wasSignedIn.current) {
      wasSignedIn.current = false
      clearColdEmailLocalDrafts(typeof window !== 'undefined' ? window.localStorage : null)
    }
  }, [isLoaded, isSignedIn])

  return null
}
