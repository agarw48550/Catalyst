'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Show, useAuth } from '@clerk/nextjs'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function InterviewPage() {
  const { t } = useLanguage()
  const { isLoaded, isSignedIn } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      router.replace('/dashboard')
    }
  }, [isLoaded, isSignedIn, router])

  if (isLoaded && isSignedIn) {
    return (
      <div className="hm-site">
        <BlueprintStage />
        <MarketingNav />
        <main id="main-content">
          <section className="hm-wrap">
            <div className="hm-page-hero hm-reveal">
              <h1>{t('interview.title')}</h1>
              <p className="lead">{t('dash.loading')}</p>
            </div>
          </section>
        </main>
        <MarketingFooter />
      </div>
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
