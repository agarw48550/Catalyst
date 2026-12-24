'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect } from 'react'
import { clearColdEmailLocalDrafts } from '@/lib/jobs/cold-email'
import { clearResumeBuilderLocalDraft } from '@/lib/resume/builder-preview'

/**
 * Clears device-local drafts whenever there is no Clerk session.
 * Runs on load (post sign-out navigation) and when isSignedIn flips to false,
 * so drafts do not survive a UserButton sign-out that remounts the tree.
 */
export function ClearLocalOnSignOut() {
  const { isLoaded, isSignedIn } = useAuth()

  useEffect(() => {
    if (!isLoaded) return
    if (isSignedIn) return
    const storage = typeof window !== 'undefined' ? window.localStorage : null
    clearColdEmailLocalDrafts(storage)
    clearResumeBuilderLocalDraft(storage)
  }, [isLoaded, isSignedIn])

  return null
}
