'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { AppShell } from '@/components/app-shell'
import { ColdEmailCompose } from '@/components/cold-email-compose'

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

export default function ColdEmailComposePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="hm-wrap hm-cold"><p>…</p></div>}>
        <ComposeInner />
      </Suspense>
    </AppShell>
  )
}
