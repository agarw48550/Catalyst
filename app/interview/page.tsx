'use client'

import Link from 'next/link'
import { Show } from '@clerk/nextjs'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function InterviewPage() {
  const { t } = useLanguage()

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
            <Show when="signed-in">
              <h2>{t('dash.stepInterview')}</h2>
              <p>{t('apps.dashboardDesc')}</p>
              <div className="hm-jobs__row-actions" style={{ marginTop: '1rem' }}>
                <Link href="/dashboard" className="hm-btn hm-btn--primary">
                  {t('nav.dashboard')}
                </Link>
                <Link href="/dashboard/new" className="hm-btn">
                  {t('dash.addJob')}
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