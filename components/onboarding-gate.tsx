'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import { ageFromMetadata } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'

type OnboardingState = {
  done: boolean
}

function isOnboardingPath(pathname: string): boolean {
  return pathname === '/dashboard/onboarding' || pathname.startsWith('/dashboard/onboarding/')
}

function isSettingsPath(pathname: string): boolean {
  return pathname === '/settings' || pathname.startsWith('/settings/')
}

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return <>{children}</>
  return <OnboardingGateInner>{children}</OnboardingGateInner>
}

function OnboardingGateInner({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser()
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useLanguage()
  const [status, setStatus] = useState<'loading' | 'ready'>('loading')
  const age = ageFromMetadata(user?.publicMetadata)

  useEffect(() => {
    if (!isLoaded || !user || age == null) {
      queueMicrotask(() => setStatus('ready'))
      return
    }
    if (isOnboardingPath(pathname) || isSettingsPath(pathname)) {
      queueMicrotask(() => setStatus('ready'))
      return
    }

    let cancelled = false
    queueMicrotask(() => setStatus('loading'))
    void (async () => {
      try {
        const response = await fetch('/api/onboarding', { cache: 'no-store' })
        if (!response.ok) {
          if (!cancelled) setStatus('ready')
          return
        }
        const data = (await response.json()) as { onboarding?: OnboardingState }
        const done = Boolean(data.onboarding?.done)
        if (!cancelled) {
          if (!done) {
            router.replace('/dashboard/onboarding')
            return
          }
          setStatus('ready')
        }
      } catch {
        if (!cancelled) setStatus('ready')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [isLoaded, user, age, pathname, router])

  if (!isLoaded || (user && age != null && status === 'loading' && !isOnboardingPath(pathname))) {
    return (
      <div className="hm-app-shell">
        <p className="hm-onboarding__gate-status" role="status" aria-live="polite">
          {t('onboarding.title')}
        </p>
      </div>
    )
  }

  return <>{children}</>
}