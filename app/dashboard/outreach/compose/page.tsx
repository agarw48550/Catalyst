'use client'

import { Suspense, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { AppShell } from '@/components/app-shell'
import { ColdEmailCompose } from '@/components/cold-email-compose'
import { useLanguage } from '@/lib/i18n/context'

function ComposeInner() {
  const params = useSearchParams()
  const company = (params.get('company') || '').trim()
  const toAddress = (params.get('to') || '').trim()
  const contactPage = (params.get('contactPage') || '').trim() || null
  const interests = (params.get('interests') || '').trim() || null
  const evidenceUrl = (params.get('evidenceUrl') || '').trim() || null
  const { t } = useLanguage()

  const ready = useMemo(() => company.length >= 2, [company])

  if (!ready) {
    return (
      <div className="hm-wrap hm-cold">
        <div className="hm-jobs__empty">
          <h1>{t('coldEmail.missingCompanyTitle')}</h1>
          <p>{t('coldEmail.missingCompanyLead')}</p>
        </div>
      </div>
    )
  }

  return (
    <ColdEmailCompose
      company={company}
      toAddress={toAddress.startsWith('http') ? '' : toAddress}
      contactPage={contactPage || (toAddress.startsWith('http') ? toAddress : null)}
      interests={interests}
      evidenceUrl={evidenceUrl}
    />
  )
}

export default function ColdEmailComposePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="hm-wrap hm-cold"><p>…</p></div>}>
        <ComposeInner />
      </Suspense>
    </AppShell>
  )
}
