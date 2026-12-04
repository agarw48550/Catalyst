'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { SignUpButton, useAuth } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { PaperStage } from '@/components/paper-stage'
import { ScrollReveal } from '@/components/scroll-reveal'
import '@/app/marketing.css'

export default function HomePage() {
  const { isSignedIn, isLoaded } = useAuth()
  const { t } = useLanguage()
  const router = useRouter()

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      router.push('/dashboard')
    }
  }, [isLoaded, isSignedIn, router])

  return (
    <div className="hm-site">
      <MarketingNav active="home" />

      <main id="main-content">
        <section className="hm-hero">
          <div className="hm-wrap">
            <div className="hm-hero__layout">
            <div className="hm-hero__inner hm-reveal">
              <h1 style={{ ['--i' as string]: 0 }}>{t('home.title')}</h1>
              <p className="lead" style={{ ['--i' as string]: 1 }}>
                {t('home.subtitle')}
              </p>

              <div className="hm-hero__actions" style={{ ['--i' as string]: 2 }}>
                <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
                  <button type="button" className="hm-btn hm-btn--primary">
                    {t('home.ctaPrimary')}
                  </button>
                </SignUpButton>
                <Link href="/jobs" className="hm-btn">
                  {t('jobs.search')}
                </Link>
              </div>
            </div>
            <PaperStage />
            </div>

            <div className="hm-path" data-alive="true" aria-label={t('home.path.label')}>
                <div className="hm-path__row">
                  <div className="hm-tile hm-tile--pear" style={{ animationDelay: '0.35s' }}>
                    <span>01</span>
                    {t('home.path.upload')}
                  </div>
                  <span className="hm-path__join" aria-hidden="true">or</span>
                  <div className="hm-tile hm-tile--mint" style={{ animationDelay: '0.48s' }}>
                    <span>01</span>
                    {t('home.path.build')}
                  </div>
                </div>
                <div className="hm-path__row">
                  <span className="hm-path__join" aria-hidden="true" />
                  <div className="hm-tile hm-tile--blue" style={{ animationDelay: '0.62s' }}>
                    <span>02</span>
                    {t('home.path.tailor')}
                  </div>
                  <span className="hm-path__join" aria-hidden="true" />
                  <div className="hm-tile" style={{ animationDelay: '0.76s' }}>
                    <span>03</span>
                    {t('home.path.interview')}
                  </div>
                </div>
              </div>

          </div>
        </section>

        <section id="live" className="hm-section hm-section--band">
          <div className="hm-wrap">
            <ScrollReveal className="hm-section__head" delay={40}>
              <h2>{t('home.live.title')}</h2>
              <p>{t('home.live.subtitle')}</p>
            </ScrollReveal>

            <div className="hm-bento">
              <ScrollReveal as="article" className="hm-card hm-bento__wide" delay={80}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.value1.title')}</h3>
                <p>{t('home.value1.desc')}</p>
                <ul>
                  <li>{t('home.live.bullet1')}</li>
                  <li>{t('home.live.bullet2')}</li>
                  <li>{t('home.live.bullet3')}</li>
                  <li>{t('home.live.bullet4')}</li>
                </ul>
                <div style={{ marginTop: 'var(--space-lg)' }}>
                  <SignUpButton mode="modal" forceRedirectUrl="/dashboard">
                    <button type="button" className="hm-btn hm-btn--primary">
                      {t('home.live.cta')}
                    </button>
                  </SignUpButton>
                </div>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__tall" delay={120}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.value3.title')}</h3>
                <p>{t('home.value3.desc')}</p>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__tall" delay={160}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.value2.title')}</h3>
                <p>{t('home.value2.desc')}</p>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__half" delay={180}>
                <span className="hm-chip">{t('common.liveNow')}</span>
                <h3>{t('home.jobs.live')}</h3>
                <p>{t('featuresPage.jobs.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/jobs">{t('jobs.search')}</Link>
                </div>
              </ScrollReveal>

              <ScrollReveal as="article" className="hm-card hm-bento__half" delay={200}>
                <span className="hm-chip hm-chip--soon">{t('common.comingSoon')}</span>
                <h3>{t('home.roadmap.research')}</h3>
                <p>{t('featuresPage.roadmap.research.desc')}</p>
                <div className="hm-roadmap">
                  <Link href="/research">{t('home.roadmap.research')}</Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>

        <section className="hm-section hm-chapter" aria-labelledby="how-heading">
          <div className="hm-wrap hm-chapter__pin">
            <ScrollReveal className="hm-section__head" delay={40}>
              <h2 id="how-heading">{t('home.how.title')}</h2>
              <p>{t('home.how.lead')}</p>
            </ScrollReveal>
            <ol className="hm-chapter__steps">
              <ScrollReveal as="li" delay={80}>
                <div>
                  <h3>{t('home.how.step1.title')}</h3>
                  <p>{t('home.how.step1.desc')}</p>
                </div>
              </ScrollReveal>
              <ScrollReveal as="li" delay={140}>
                <div>
                  <h3>{t('home.how.step2.title')}</h3>
                  <p>{t('home.how.step2.desc')}</p>
                </div>
              </ScrollReveal>
              <ScrollReveal as="li" delay={200}>
                <div>
                  <h3>{t('home.how.step3.title')}</h3>
                  <p>{t('home.how.step3.desc')}</p>
                </div>
              </ScrollReveal>
            </ol>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  )
}
