'use client'

import dynamic from 'next/dynamic'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

/**
 * Keep SSR on so the first paint includes the search shell (header + form +
 * results). `ssr: false` left only a results skeleton and caused ~0.8–0.9 CLS
 * when the form jumped in after the chunk loaded.
 */
const PublicJobBoard = dynamic(
  () => import('@/components/public-job-board').then((mod) => mod.PublicJobBoard),
  {
    loading: () => (
      <div className="hm-jobs">
        <div className="hm-wrap hm-jobs__layout">
          <header className="hm-jobs__header" aria-hidden="true">
            <h1>Jobs</h1>
            <p className="lead">&nbsp;</p>
          </header>
          <div className="hm-jobs__panel hm-jobs__panel--skeleton" aria-hidden="true">
            <div className="hm-jobs__panel-head">
              <div>
                <h2>&nbsp;</h2>
                <p>&nbsp;</p>
              </div>
            </div>
            <div className="hm-jobs__form-skeleton">
              <span />
              <span />
              <span />
            </div>
          </div>
          <section className="hm-jobs__results" aria-busy="true">
            <div className="hm-jobs__results-skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </section>
        </div>
      </div>
    ),
  }
)

export default function JobsPage() {
  return (
    <div className="hm-site">
      <BlueprintStage quiet staticBackground />
      <MarketingNav active="jobs" />
      <main id="main-content">
        <PublicJobBoard />
      </main>
      <MarketingFooter />
    </div>
  )
}
