'use client'

import { AppHeader } from '@/components/app-header'
import { JobResearch } from '@/components/job-research'
import '@/app/marketing.css'

export default function JobsPage() {
  return (
    <div className="hm-site">
      <AppHeader />
      <main id="main-content">
        <JobResearch />
      </main>
    </div>
  )
}
