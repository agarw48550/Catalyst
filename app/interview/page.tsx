'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Show, useUser } from '@clerk/nextjs'
import { Loader2 } from 'lucide-react'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { AppShell } from '@/components/app-shell'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

/**
 * Entry for interview practice. Signed-out users see a sign-in CTA.
 * Signed-in users are sent to a saved job with a resume (or to add a job).
 */
export default function InterviewPage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  const { t } = useLanguage()

  useEffect(() => {
    if (!isLoaded || !user) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/applications')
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
        if (!cancelled) router.replace('/dashboard/new')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLoaded, user, router])

  if (isLoaded && user) {
    return (
      <AppShell mainClassName="hm-wrap hm-dash">
        <div className="hm-dash__empty hm-dash__empty--inline" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p>{t('dash.loading')}</p>
        </div>
      </AppShell>
    )
  }

  return (
    <div className="hm-site">
      <BlueprintStage />
      <MarketingNav />
      <main id="main-content">
        <section className="hm-wrap">
          <div className="hm-page-hero hm-reveal">
            <h1>{t('interview.title')}</h1>
            <p className="lead">{t('interview.publicLead')}</p>
          </div>
          <div className="hm-jobs__empty">
            <Show when="signed-out">
              <h2>{t('interview.signInToPractice')}</h2>
              <p>{t('home.value3.desc')}</p>
              <div className="hm-jobs__row-actions" style={{ marginTop: '1rem' }}>
                <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary">
                  {t('nav.getStarted')}
                </Link>
                <Link href="/auth/login" prefetch={false} className="hm-btn">
                  {t('nav.login')}
                </Link>
              </div>
            </Show>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  )
}
