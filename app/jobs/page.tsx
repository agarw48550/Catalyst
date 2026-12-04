'use client'

import { MarketingFooter, MarketingNav } from '@/components/marketing-chrome'
import { JobResearch } from '@/components/job-research'
import '@/app/marketing.css'

export default function JobsPage() {
  return (
    <div className="hm-site">
      <MarketingNav active="jobs" />
      <main id="main-content">
        <JobResearch />
      </main>
      <MarketingFooter />
    </div>
  )
}
