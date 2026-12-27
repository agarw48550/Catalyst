'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { hasSessionCookieHint } from '@/components/clerk-provider'

/** Signed-in visitors leave the public interview CTA for a saved role. */
export function InterviewRedirect() {
  const router = useRouter()

  useEffect(() => {
    if (!hasSessionCookieHint()) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/applications')
        if (!res.ok) {
          if (!cancelled) router.replace('/dashboard')
          return
        }
        const data = await res.json().catch(() => ({}))
        const apps = Array.isArray(data.applications) ? data.applications : []
        const ready = apps.find((app: { resume_text?: string | null }) => Boolean(app.resume_text?.trim()))
        const target = ready || apps[0]
        if (!cancelled) {
          router.replace(
            target
              ? `/applications/${target.id}${ready ? '?step=interview' : ''}`
              : '/dashboard/new'
          )
        }
      } catch {
        if (!cancelled) router.replace('/dashboard')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [router])

  return null
}
