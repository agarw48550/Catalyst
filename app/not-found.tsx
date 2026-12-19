'use client'

import Link from 'next/link'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function NotFound() {
  const { t } = useLanguage()

  return (
    <div className="hm-site">
      <BlueprintStage />
      <MarketingNav />
      <main id="main-content">
        <section className="hm-wrap">
          <div className="hm-page-hero hm-reveal">
            <h1>{t('notFound.title')}</h1>
            <p className="lead">{t('notFound.message')}</p>
            <div className="hm-hero__actions" style={{ marginTop: '1.5rem' }}>
              <Link href="/" className="hm-btn hm-btn--primary">
                {t('comingSoon.backToHome')}
              </Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  )
}