'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Mail } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/context'
import { companyKeyFromName, listLocalDraftKeys, readLocalDraft } from '@/lib/jobs/cold-email'

interface DraftSummary {
  companyKey: string
  company: string
  subject: string
  toAddress: string
  updatedAt: string
}

export function ColdEmailDraftsPanel() {
  const { t } = useLanguage()
  const [drafts, setDrafts] = useState<DraftSummary[]>([])

  useEffect(() => {
    let cancelled = false
    async function load() {
      const byKey = new Map<string, DraftSummary>()

      if (typeof window !== 'undefined') {
        for (const key of listLocalDraftKeys(window.localStorage)) {
          const local = readLocalDraft(key, window.localStorage)
          if (!local) continue
          byKey.set(key, {
            companyKey: key,
            company: local.company,
            subject: local.subject,
            toAddress: local.toAddress,
            updatedAt: local.updatedAt,
          })
        }
      }

      try {
        const response = await fetch('/api/jobs/cold-email-drafts')
        if (response.ok) {
          const payload = await response.json()
          for (const row of payload.drafts || []) {
            const key = String(row.companyKey || companyKeyFromName(String(row.company || '')))
            const existing = byKey.get(key)
            const updatedAt = String(row.updatedAt || '')
            if (!existing || Date.parse(updatedAt) >= Date.parse(existing.updatedAt)) {
              byKey.set(key, {
                companyKey: key,
                company: String(row.company || existing?.company || key),
                subject: String(row.subject || ''),
                toAddress: String(row.toAddress || ''),
                updatedAt,
              })
            }
          }
        }
      } catch {
        // local-only is fine
      }

      if (!cancelled) {
        setDrafts(
          [...byKey.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 8)
        )
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="hm-dash__panel" aria-labelledby="dash-cold-drafts-heading">
      <div className="hm-dash__panel-head">
        <h2 id="dash-cold-drafts-heading">{t('coldEmail.draftsHeading')}</h2>
        <Link href="/dashboard/outreach/compose" className="hm-dash__note">
          {t('coldEmail.newDraft')}
        </Link>
      </div>
      {drafts.length === 0 ? (
        <p className="hm-dash__note">{t('coldEmail.draftsEmpty')}</p>
      ) : (
        <div className="hm-dash__list">
          {drafts.map((draft) => {
            const params = new URLSearchParams()
            params.set('company', draft.company)
            if (draft.toAddress) params.set('to', draft.toAddress)
            return (
              <Link
                key={draft.companyKey}
                href={`/dashboard/outreach/compose?${params.toString()}`}
                className="hm-dash__card"
              >
                <div className="hm-dash__card-main">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                  <div>
                    <h3>{draft.company}</h3>
                    <p>{draft.subject || t('coldEmail.openDraft')}</p>
                  </div>
                </div>
                <div className="hm-dash__card-meta">
                  <span>{t('coldEmail.openDraft')}</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
