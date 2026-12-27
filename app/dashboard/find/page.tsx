'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { JobResearch } from '@/components/job-research'
import { useLanguage } from '@/lib/i18n/context'

export default function FindJobsPage() {
  const { t } = useLanguage()

  return (
    <AppShell>
      <div className="hm-dash__back">
        <Link href="/dashboard" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('apps.backToDashboard')}
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="hm-dash hm-dash--status" role="status">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            <p>{t('jobs.searching')}</p>
          </div>
        }
      >
        <JobResearch />
      </Suspense>
    </AppShell>
  )
}
