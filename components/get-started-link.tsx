'use client'

import Link from 'next/link'
import { Show } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'

/** Session-aware primary CTA: dashboard when signed in, sign-up when signed out. */
export function GetStartedLink({ className = 'hm-btn hm-btn--primary' }: { className?: string }) {
  const { t } = useLanguage()

  return (
    <>
      <Show when="signed-out">
        <Link href="/auth/signup" prefetch={false} className={className}>
          {t('nav.getStarted')}
        </Link>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className={className}>
          {t('nav.dashboard')}
        </Link>
      </Show>
    </>
  )
}
