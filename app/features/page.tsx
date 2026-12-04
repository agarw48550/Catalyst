'use client'

import Link from 'next/link'
import { SignUpButton } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import '@/app/marketing.css'

export default function FeaturesPage() {
  const { t } = useLanguage()

  return (
    <div className="hm-site">
      <MarketingNav active="features" />

      <main id="main-content">
        <section className="hm-wrap">
          <div className="hm-page-hero hm-reveal">
            <h1 style={{ ['--i' as string]: 0 }}>{t('featuresPage.title')}</h1>
            <p className="lead" style={{ ['--i' as string]: 1 }}>
              {t('featuresPage.subtitle')}
            </p>
          </div>
        </section>

        <section className="hm-section hm-section--band">
          <div className="hm-wrap">
            <div className="hm-bento">
              <article className="hm-card hm-bento__wide">
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('dash.resumeBuilder')}</h3>
                <p>{t('featuresPage.resume.desc')}</p>
                <div className="hm-grid-3" style={{ marginTop: 'var(--space-lg)' }}>
                  <div>
                    <h3>{t('featuresPage.point1.title')}</h3>
                    <p>{t('featuresPage.point1.desc')}</p>
                  </div>
                  <div>
                    <h3>{t('featuresPage.point2.title')}</h3>
                    <p>{t('featuresPage.point2.desc')}</p>
                  </div>
                  <div>
                    <h3>{t('featuresPage.point3.title')}</h3>
                    <p>{t('featuresPage.point3.desc')}</p>
                  </div>
                </div>
                <div style={{ marginTop: 'var(--space-lg)' }}>
                  <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
                    <button type="button" className="hm-btn hm-btn--primary">
                      {t('home.live.cta')}
                    </button>
                  </SignUpButton>
                </div>
              </article>

              <article className="hm-card hm-bento__tall">
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.value3.title')}</h3>
                <p>{t('featuresPage.point4.desc')}</p>
              </article>

              <article className="hm-card hm-bento__half">
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('featuresPage.jobs.title')}</h3>
                <p>{t('featuresPage.jobs.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/jobs">{t('jobs.search')}</Link>
                </div>
              </article>

              <article className="hm-card hm-bento__half">
                <span className="hm-chip hm-chip--soon">{t('common.comingSoon')}</span>
                <h3>{t('home.roadmap.research')}</h3>
                <p>{t('featuresPage.roadmap.research.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/research">{t('home.roadmap.research')}</Link>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  )
}
