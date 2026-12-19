'use client'

import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { BlueprintStage } from '@/components/blueprint-stage'
import { PublicJobBoard } from '@/components/public-job-board'
import '@/app/marketing.css'

export default function JobsPage() {
  return (
    <div className="hm-site">
      <BlueprintStage />
      <MarketingNav active="jobs" />
      <main id="main-content">
        <PublicJobBoard />
      </main>
      <MarketingFooter />
    </div>
  )
}