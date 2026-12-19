'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { JobResearch } from '@/components/job-research'
import { useLanguage } from '@/lib/i18n/context'

export default function FindJobsPage() {
  const { t } = useLanguage()

  return (
    <AppShell mainClassName="">
      <div className="hm-wrap pt-6">
        <Link href="/dashboard" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('apps.backToDashboard')}
        </Link>
      </div>
      <JobResearch />
    </AppShell>
  )
}
