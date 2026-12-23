'use client'

import Link from 'next/link'
import { UserButton, useAuth } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { useClerkBoot } from '@/components/clerk-provider'

/** Clerk-backed nav actions — loaded only after Clerk boots. */
export function ClerkNavActions({
  signedOut,
}: {
  signedOut: React.ReactNode
}) {
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded) {
    return <span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>
  }

  if (isSignedIn) {
    return (
      <span className="hm-auth-slot hm-auth-slot--nav">
        <UserButton userProfileMode="navigation" userProfileUrl="/settings" />
      </span>
    )
  }

  return <span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>
}

export function ClerkSheetActions({
  signedOut,
  onNavigate,
}: {
  signedOut: React.ReactNode
  onNavigate?: () => void
}) {
  const { t } = useLanguage()
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded || !isSignedIn) return <>{signedOut}</>
  return (
    <Link href="/dashboard" onClick={onNavigate}>
      {t('nav.dashboard')}
    </Link>
  )
}

export function ClerkFooterActions({ signedOut }: { signedOut: React.ReactNode }) {
  const { t } = useLanguage()
  const { isLoaded, isSignedIn } = useAuth()

  if (!isLoaded || !isSignedIn) return <>{signedOut}</>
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
