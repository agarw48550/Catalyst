'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { PaperStage } from '@/components/paper-stage'
import { BlueprintStage } from '@/components/blueprint-stage'
import { ScrollReveal } from '@/components/scroll-reveal'
import '@/app/marketing.css'

export default function HomePage() {
  const { t } = useLanguage()
  const [pathAlive, setPathAlive] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setPathAlive(true)
      return
    }
    let cancelled = false
    const enable = () => {
      if (!cancelled) setPathAlive(true)
    }
    const ric = window.requestIdleCallback?.bind(window)
    if (ric) {
      const id = ric(enable, { timeout: 1600 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }
    const timer = window.setTimeout(enable, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <div className="hm-site">
      <BlueprintStage />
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
                  <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary">
                    {t('home.ctaPrimary')}
                  </Link>
                  <Link href="/jobs" className="hm-btn">
                    {t('jobs.search')}
                  </Link>
                </div>
              </div>
              <PaperStage />
            </div>

            <ol className="hm-path" data-alive={pathAlive ? 'true' : 'false'} aria-label={t('home.path.label')}>
              <li className="hm-tile hm-tile--pear">
                <span>01</span>
                {t('home.path.upload')}
              </li>
              <li className="hm-path__join hm-path__join--line" aria-hidden="true" />
              <li className="hm-tile hm-tile--mint">
                <span>02</span>
                {t('home.path.build')}
              </li>
              <li className="hm-path__join hm-path__join--line" aria-hidden="true" />
              <li className="hm-tile hm-tile--blue">
                <span>03</span>
                {t('home.path.tailor')}
              </li>
              <li className="hm-path__join hm-path__join--line" aria-hidden="true" />
              <li className="hm-tile">
                <span>04</span>
                {t('home.path.interview')}
              </li>
            </ol>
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
                  <Link href="/auth/signup" prefetch={false} className="hm-btn hm-btn--primary">
                    {t('home.live.cta')}
                  </Link>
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
