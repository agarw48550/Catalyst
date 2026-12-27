'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { GetStartedLink } from '@/components/get-started-link'
import { ScrollReveal } from '@/components/scroll-reveal'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

export default function FeaturesPage() {
  const { t } = useLanguage()

  return (
    <div className="hm-site">
      <BlueprintStage quiet staticBackground />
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

        <section className="hm-section hm-section--band" aria-labelledby="features-live-heading">
          <div className="hm-wrap">
            <h2 id="features-live-heading" className="visually-hidden">{t('home.live.label')}</h2>
            <div className="hm-bento hm-bento--features">
              <ScrollReveal as="article" className="hm-card hm-bento__wide" delay={60}>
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
                  <GetStartedLink />
                </div>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__half" delay={100}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.value3.title')}</h3>
                <p>{t('featuresPage.point4.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/interview">{t('nav.interview')}</Link>
                </div>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__half" delay={140}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('featuresPage.jobs.title')}</h3>
                <p>{t('featuresPage.jobs.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/jobs">{t('nav.jobs')}</Link>
                </div>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__half" delay={180}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.roadmap.research')}</h3>
                <p>{t('featuresPage.roadmap.research.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/dashboard/tracker">{t('tracker.viewBoard')}</Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  )
}
