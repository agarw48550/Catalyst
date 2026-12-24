'use client'

import dynamic from 'next/dynamic'
import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

const PublicJobBoard = dynamic(
  () => import('@/components/public-job-board').then((mod) => mod.PublicJobBoard),
  {
    ssr: false,
    loading: () => (
      <div className="hm-jobs">
        <div className="hm-wrap hm-jobs__layout">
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
