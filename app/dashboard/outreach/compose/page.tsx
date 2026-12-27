'use client'

import { Suspense } from 'react'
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

function ComposeFallback() {
  const { t } = useLanguage()
  return (
    <div className="hm-wrap hm-cold" role="status">
      <p>{t('compose.loading')}</p>
    </div>
  )
}

export default function ColdEmailComposePage() {
  return (
    <AppShell>
      <Suspense fallback={<ComposeFallback />}>
        <ComposeInner />
      </Suspense>
    </AppShell>
  )
}
