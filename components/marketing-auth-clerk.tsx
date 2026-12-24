'use client'

import Link from 'next/link'
import { UserButton, useAuth } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { useClerkBoot } from '@/components/clerk-provider'
import type { ReactNode } from 'react'

/** Clerk-backed nav actions — loaded only after Clerk boots. */
export function ClerkNavActions({
  signedOut,
  expectSession = false,
  pending,
}: {
  signedOut: ReactNode
  expectSession?: boolean
  pending?: ReactNode
}) {
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded) {
    return (
      <span className="hm-auth-slot hm-auth-slot--nav">
        {expectSession && pending ? pending : signedOut}
      </span>
    )
  }

  if (isSignedIn) {
    return (
      <span className="hm-auth-slot hm-auth-slot--nav hm-auth-slot--user">
        <UserButton userProfileMode="navigation" userProfileUrl="/settings" />
      </span>
    )
  }

  return <span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>
}

export function ClerkSheetActions({
  signedOut,
  onNavigate,
  expectSession = false,
}: {
  signedOut: ReactNode
  onNavigate?: () => void
  expectSession?: boolean
}) {
  const { t } = useLanguage()
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded) return expectSession ? null : <>{signedOut}</>
  if (!isSignedIn) return <>{signedOut}</>
  return (
    <Link href="/dashboard" onClick={onNavigate}>
      {t('nav.dashboard')}
    </Link>
  )
}

export function ClerkFooterActions({
  signedOut,
  expectSession = false,
}: {
  signedOut: ReactNode
  expectSession?: boolean
}) {
  const { t } = useLanguage()
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded) return expectSession ? null : <>{signedOut}</>
  if (!isSignedIn) return <>{signedOut}</>
  return <Link href="/dashboard">{t('nav.dashboard')}</Link>
}

export function ClerkGetStartedLink({ className }: { className: string }) {
  const { t } = useLanguage()
  const { ensureReady } = useClerkBoot()
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded || !isSignedIn) {
    return (
      <Link href="/auth/signup" prefetch={false} className={className} onClick={ensureReady}>
        {t('nav.getStarted')}
      </Link>
    )
  }

  return (
    <Link href="/dashboard" className={className}>
      {t('nav.dashboard')}
    </Link>
  )
}
