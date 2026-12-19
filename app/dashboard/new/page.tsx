'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { BlueprintStage } from '@/components/blueprint-stage'
import { JobApplicationForm } from '@/components/job-application-form'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function NewApplicationPage() {
  const { t } = useLanguage()

  return (
    <div className="relative min-h-screen bg-background">
      <BlueprintStage quiet />
      <AppHeader />

      <main id="main-content" className="hm-wrap hm-dash">
        <Link href="/dashboard" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('apps.backToDashboard')}
        </Link>
        <div className="hm-dash__form-card">
          <JobApplicationForm />
        </div>
      </main>
    </div>
  )
}
