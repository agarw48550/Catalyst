'use client'

import Link from 'next/link'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import { InterviewRedirect } from './interview-redirect'
import '@/app/marketing.css'

/**
 * Entry for interview practice. Signed-out users see a sign-in CTA on first paint.
 * Signed-in users are sent to a saved job with a resume (or to add a job).
 */
export default function InterviewPage() {
  const { t } = useLanguage()

  return (
    <div className="hm-site">
      <InterviewRedirect />
      <BlueprintStage quiet staticBackground />
      <MarketingNav />
      <main id="main-content">
        <section className="hm-wrap">
          <div className="hm-page-hero hm-reveal">
            <h1>{t('interview.title')}</h1>
            <p className="lead">{t('interview.publicLead')}</p>
          </div>
          <div className="hm-jobs__empty hm-interview-cta">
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
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  )
}
