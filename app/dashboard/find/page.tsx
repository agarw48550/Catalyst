'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { JobResearch } from '@/components/job-research'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function FindJobsPage() {
  const { t } = useLanguage()

  return (
    <div className="relative min-h-screen bg-background">
      <BlueprintStage quiet staticBackground />
      <AppHeader />
      <main id="main-content">
        <div className="hm-wrap pt-6">
          <Link href="/dashboard" className="hm-btn hm-btn--ghost">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('apps.backToDashboard')}
          </Link>
        </div>
        <JobResearch />
      </main>
    </div>
  )
}
