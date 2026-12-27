'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { GetStartedLink } from '@/components/get-started-link'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

const HomeLandingBody = dynamic(
  () => import('@/components/home-landing-body').then((mod) => mod.HomeLandingBody),
  {
    loading: () => <div className="hm-landing-body-slot" aria-hidden="true" />,
  }
)

const PaperStage = dynamic(
  () => import('@/components/paper-stage').then((mod) => mod.PaperStage),
  { loading: () => <div className="hm-paper" aria-hidden="true" /> }
)

export default function HomeClient() {
  const { t } = useLanguage()
  const [pathAlive, setPathAlive] = useState(false)
  const [bodyReady, setBodyReady] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mobile =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 48rem)').matches
    if (reduce || !mobile) {
      setPathAlive(true)
      setBodyReady(true)
      return
    }
    let cancelled = false
    const enable = () => {
      if (!cancelled) {
        setPathAlive(true)
        setBodyReady(true)
      }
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
      <MarketingNav active="home" />

      <main id="main-content">
        <section className="hm-hero" aria-labelledby="home-brand">
          <BlueprintStage quiet heroScoped />
          <div className="hm-wrap">
            <div className="hm-hero__layout">
              <div className="hm-hero__inner hm-reveal">
                <h1 className="hm-hero__brand" id="home-brand" style={{ ['--i' as string]: 0 }}>
                  Catalyst
                </h1>
                <p className="hm-hero__tagline" style={{ ['--i' as string]: 1 }}>
                  {t('home.title')}
                </p>
                <p className="lead" style={{ ['--i' as string]: 2 }}>
                  {t('home.subtitle')}
                </p>
                <div className="hm-hero__actions" style={{ ['--i' as string]: 3 }}>
                  <GetStartedLink />
                  <Link href="/jobs" className="hm-btn hm-btn--ghost">
                    {t('jobs.search')}
                  </Link>
                </div>
              </div>
              <PaperStage />
            </div>
          </div>
        </section>

        <section className="hm-path-section" aria-label={t('home.path.label')}>
          <div className="hm-wrap">
            <ol className="hm-path" data-alive={pathAlive ? 'true' : 'false'}>
              <li className="hm-tile hm-tile--pear">
                <span>01</span>
                {t('home.path.upload')}
              </li>
              <li className="hm-path__join hm-path__join--line" aria-hidden="true" />
              <li className="hm-tile hm-tile--mint">
                <span>02</span>
                {t('home.path.tailor')}
              </li>
              <li className="hm-path__join hm-path__join--line" aria-hidden="true" />
              <li className="hm-tile hm-tile--blue">
                <span>03</span>
                {t('home.path.interview')}
              </li>
            </ol>
          </div>
        </section>

        {bodyReady ? <HomeLandingBody /> : <div className="hm-landing-body-slot" aria-hidden="true" />}
      </main>

      <MarketingFooter />
    </div>
  )
}
