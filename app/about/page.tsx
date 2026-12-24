'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { GetStartedLink } from '@/components/get-started-link'
import { ScrollReveal } from '@/components/scroll-reveal'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

export default function AboutPage() {
  const { t } = useLanguage()

  return (
    <div className="hm-site">
      <BlueprintStage quiet staticBackground />
      <MarketingNav active="about" />

      <main id="main-content">
        <section className="hm-wrap">
          <div className="hm-page-hero hm-reveal">
            <h1 style={{ ['--i' as string]: 0 }}>{t('about.title')}</h1>
            <p className="lead" style={{ ['--i' as string]: 1 }}>
              {t('about.desc')}
            </p>
          </div>
        </section>

        <section className="hm-section hm-section--band">
          <div className="hm-wrap">
            <div className="hm-grid-3">
              <ScrollReveal as="article" className="hm-card" delay={60}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('about.card1.title')}</h3>
                <p>{t('about.card1.desc')}</p>
              </ScrollReveal>
              <ScrollReveal as="article" className="hm-card" delay={110}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('about.card2.title')}</h3>
                <p>{t('about.card2.desc')}</p>
              </ScrollReveal>
              <ScrollReveal as="article" className="hm-card" delay={160}>
                <span className="hm-chip hm-chip--soon">{t('common.comingSoon')}</span>
                <h3>{t('about.card3.title')}</h3>
                <p>{t('about.card3.desc')}</p>
              </ScrollReveal>
            </div>
          </div>
        </section>

        <section className="hm-section">
          <div className="hm-wrap hm-split">
            <article className="hm-card">
              <h2>{t('about.includes.title')}</h2>
              <ul>
                <li>{t('about.includes.bullet1')}</li>
                <li>{t('about.includes.bullet2')}</li>
                <li>{t('about.includes.bullet3')}</li>
                <li>{t('about.includes.bullet4')}</li>
                <li>{t('about.includes.bullet5')}</li>
              </ul>
              <div style={{ marginTop: 'var(--space-lg)' }}>
                <GetStartedLink />
              </div>
            </article>

            <article className="hm-card">
              <h2>{t('about.removed.title')}</h2>
              <ul>
                <li>{t('home.roadmap.tailor')}</li>
                <li>{t('home.roadmap.research')}</li>
                <li>{t('home.roadmap.onboarding')}</li>
                <li>{t('home.roadmap.gmail')}</li>
              </ul>
              <p style={{ marginTop: 'var(--space-md)' }}>{t('about.removed.desc')}</p>
              <div className="hm-roadmap">
                <Link href="/features">{t('nav.features')}</Link>
              </div>
            </article>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  )
}
