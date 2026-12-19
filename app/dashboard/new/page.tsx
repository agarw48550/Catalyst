'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { JobApplicationForm } from '@/components/job-application-form'
import { useLanguage } from '@/lib/i18n/context'

export default function NewApplicationPage() {
  const { t } = useLanguage()

  return (
    <AppShell>
      <Link href="/dashboard" className="hm-btn hm-btn--ghost">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('apps.backToDashboard')}
      </Link>
      <div className="hm-dash__form-card">
        <JobApplicationForm />
      </div>
    </AppShell>
  )
}
