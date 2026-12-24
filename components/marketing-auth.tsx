'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { Suspense, lazy, type ReactNode } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingClerkIsland, useClerkBoot } from '@/components/clerk-provider'
import { AuthErrorBoundary } from '@/components/auth-error-boundary'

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

/** Reserved nav slot while Clerk loads for a likely signed-in visitor — avoids CTA flash / CLS. */
function NavAuthPending() {
  return (
    <span
      className="hm-auth-slot hm-auth-slot--nav hm-auth-slot--pending"
      aria-hidden="true"
    />
  )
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

function wrapIsland(fallback: ReactNode, island: ReactNode) {
  return (
    <AuthErrorBoundary fallback={fallback}>
      <WithFallback fallback={fallback}>
        <MarketingClerkIsland>{island}</MarketingClerkIsland>
      </WithFallback>
    </AuthErrorBoundary>
  )
}

/** Nav auth cluster — SSR signed-out CTAs, swap once Clerk boots. */
export function MarketingNavAuth({ onNavigate }: { onNavigate?: () => void }) {
  const { ready, expectSession } = useClerkBoot()
  const signedOut = <SignedOutNavActions onNavigate={onNavigate} />
  const pending = <NavAuthPending />
  const reserve = expectSession ? pending : <span className="hm-auth-slot hm-auth-slot--nav">{signedOut}</span>

  if (!ready) return reserve

  return wrapIsland(
    reserve,
    <ClerkNavActions signedOut={signedOut} expectSession={expectSession} pending={pending} />
  )
}

export function MarketingSheetAuth({ onNavigate }: { onNavigate?: () => void }) {
  const { ready, expectSession } = useClerkBoot()
  const signedOut = <SignedOutSheetActions onNavigate={onNavigate} />
  const fallback = expectSession ? null : signedOut
  if (!ready) return <>{fallback}</>
  return wrapIsland(
    fallback,
    <ClerkSheetActions signedOut={signedOut} onNavigate={onNavigate} expectSession={expectSession} />
  )
}

export function MarketingFooterAuth() {
  const { ready, expectSession } = useClerkBoot()
  const signedOut = <SignedOutFooterActions />
  const reserve = expectSession ? (
    <span className="hm-auth-slot hm-auth-slot--footer hm-auth-slot--pending" aria-hidden="true" />
  ) : (
    <span className="hm-auth-slot hm-auth-slot--footer">{signedOut}</span>
  )

  if (!ready) return reserve

  return (
    <span className="hm-auth-slot hm-auth-slot--footer">
      {wrapIsland(reserve, <ClerkFooterActions signedOut={signedOut} expectSession={expectSession} />)}
    </span>
  )
}

/** Hero/body primary CTA with reserved size before Clerk loads. */
export function MarketingGetStartedLink({ className = 'hm-btn hm-btn--primary' }: { className?: string }) {
  const { t } = useLanguage()
  const { ready, ensureReady, expectSession } = useClerkBoot()

  const signedOut = (
    <Link href="/auth/signup" prefetch={false} className={className} onClick={ensureReady}>
      {t('nav.getStarted')}
    </Link>
  )

  const reserve = expectSession ? (
    <span className={`hm-auth-slot hm-auth-slot--hero hm-auth-slot--pending`}>
      <span className={className} aria-hidden="true">
        {t('nav.dashboard')}
      </span>
    </span>
  ) : (
    <span className="hm-auth-slot hm-auth-slot--hero">{signedOut}</span>
  )

  if (!ready) return reserve

  return (
    <span className="hm-auth-slot hm-auth-slot--hero">
      {wrapIsland(reserve, <ClerkGetStartedLink className={className} />)}
    </span>
  )
}
