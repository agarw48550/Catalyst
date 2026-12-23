'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { Suspense, lazy, type ReactNode } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingClerkIsland, useClerkBoot } from '@/components/clerk-provider'

const ClerkNavActions = dynamic(
  () => import('@/components/marketing-auth-clerk').then((mod) => mod.ClerkNavActions),
  { ssr: false }
)

const ClerkSheetActions = dynamic(
  () => import('@/components/marketing-auth-clerk').then((mod) => mod.ClerkSheetActions),
  { ssr: false }
)

const ClerkFooterActions = dynamic(
  () => import('@/components/marketing-auth-clerk').then((mod) => mod.ClerkFooterActions),
  { ssr: false }
)

const ClerkGetStartedLink = lazy(() =>
  import('@/components/marketing-auth-clerk').then((mod) => ({ default: mod.ClerkGetStartedLink }))
)

function WithFallback({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return <Suspense fallback={fallback}>{children}</Suspense>
}

function SignedOutNavActions({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useLanguage()
  const { ensureReady } = useClerkBoot()

  return (
    <>
      <Link
        href="/auth/login"
        prefetch={false}
        className="hm-btn hm-btn--ghost hm-nav__login"
        onClick={() => {
          ensureReady()
          onNavigate?.()
        }}
      >
        {t('nav.login')}
      </Link>
      <Link
        href="/auth/signup"
        prefetch={false}
        className="hm-btn hm-btn--primary hm-nav__cta hm-nav__cta--desktop"
        onClick={() => {
          ensureReady()
          onNavigate?.()
        }}
      >
        {t('nav.getStarted')}
      </Link>
    </>
  )
}

function SignedOutSheetActions({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useLanguage()
  const { ensureReady } = useClerkBoot()

  return (
    <>
      <Link
        href="/auth/login"
        prefetch={false}
        onClick={() => {
          ensureReady()
          onNavigate?.()
        }}
      >
        {t('nav.login')}
      </Link>
      <Link
        href="/auth/signup"
        prefetch={false}
        className="hm-btn hm-btn--primary hm-nav__sheet-cta"
        onClick={() => {
          ensureReady()
          onNavigate?.()
        }}
      >
        {t('nav.getStarted')}
      </Link>
    </>
  )
}

function SignedOutFooterActions() {
  const { t } = useLanguage()
  const { ensureReady } = useClerkBoot()

  return (
    <>
      <Link href="/auth/login" prefetch={false} onClick={ensureReady}>
        {t('nav.login')}
      </Link>
      <Link href="/auth/signup" prefetch={false} onClick={ensureReady}>
        {t('nav.getStarted')}
      </Link>
    </>
  )
}

/** Nav auth cluster — SSR signed-out CTAs, swap once Clerk boots. */
export function MarketingNavAuth({ onNavigate }: { onNavigate?: () => void }) {
  const { ready } = useClerkBoot()
  const signedOut = <SignedOutNavActions onNavigate={onNavigate} />

  if (!ready) {
    return <span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>
  }

  return (
    <WithFallback fallback={<span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>}>
      <MarketingClerkIsland>
        <ClerkNavActions signedOut={signedOut} />
      </MarketingClerkIsland>
    </WithFallback>
  )
}

export function MarketingSheetAuth({ onNavigate }: { onNavigate?: () => void }) {
  const { ready } = useClerkBoot()
  const signedOut = <SignedOutSheetActions onNavigate={onNavigate} />
  if (!ready) return signedOut
  return (
    <WithFallback fallback={signedOut}>
      <MarketingClerkIsland>
        <ClerkSheetActions signedOut={signedOut} onNavigate={onNavigate} />
      </MarketingClerkIsland>
    </WithFallback>
  )
}

export function MarketingFooterAuth() {
  const { ready } = useClerkBoot()
  const signedOut = <SignedOutFooterActions />

  if (!ready) {
    return <span className="hm-auth-slot hm-auth-slot--footer">{signedOut}</span>
  }

  return (
    <span className="hm-auth-slot hm-auth-slot--footer">
      <WithFallback fallback={signedOut}>
        <MarketingClerkIsland>
          <ClerkFooterActions signedOut={signedOut} />
        </MarketingClerkIsland>
      </WithFallback>
    </span>
  )
}

/** Hero/body primary CTA with reserved size before Clerk loads. */
export function MarketingGetStartedLink({ className = 'hm-btn hm-btn--primary' }: { className?: string }) {
  const { t } = useLanguage()
  const { ready, ensureReady } = useClerkBoot()

  const signedOut = (
    <Link href="/auth/signup" prefetch={false} className={className} onClick={ensureReady}>
      {t('nav.getStarted')}
    </Link>
  )

  if (!ready) {
    return <span className="hm-auth-slot hm-auth-slot--hero">{signedOut}</span>
  }

  return (
    <span className="hm-auth-slot hm-auth-slot--hero">
      <WithFallback fallback={signedOut}>
        <MarketingClerkIsland>
          <ClerkGetStartedLink className={className} />
        </MarketingClerkIsland>
      </WithFallback>
    </span>
  )
}
