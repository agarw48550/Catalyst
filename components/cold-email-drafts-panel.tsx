'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Mail, Trash2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/context'
import {
  companyKeyFromName,
  deleteLocalDraft,
  listLocalDraftKeys,
  readLocalDraft,
} from '@/lib/jobs/cold-email'
import { useToast } from '@/hooks/use-toast'

interface DraftSummary {
  companyKey: string
  company: string
  subject: string
  toAddress: string
  updatedAt: string
}

export function ColdEmailDraftsPanel() {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [drafts, setDrafts] = useState<DraftSummary[]>([])
  const [deletingKey, setDeletingKey] = useState<string | null>(null)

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

    setDrafts(
      [...byKey.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 8)
    )
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await load()
      if (cancelled) return
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function removeDraft(draft: DraftSummary) {
    if (deletingKey) return
    const ok = window.confirm(t('coldEmail.deleteConfirm'))
    if (!ok) return
    setDeletingKey(draft.companyKey)
    try {
      deleteLocalDraft(draft.companyKey, window.localStorage)
      await fetch(
        `/api/jobs/cold-email-drafts?companyKey=${encodeURIComponent(draft.companyKey)}`,
        { method: 'DELETE' }
      )
      setDrafts((current) => current.filter((item) => item.companyKey !== draft.companyKey))
      toast({ title: t('coldEmail.deleted') })
    } catch {
      toast({ title: t('coldEmail.deleteFailed') })
    } finally {
      setDeletingKey(null)
    }
  }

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
              <div key={draft.companyKey} className="hm-dash__card hm-dash__card--row">
                <Link
                  href={`/dashboard/outreach/compose?${params.toString()}`}
                  className="hm-dash__card-main"
                >
                  <Mail className="h-5 w-5" aria-hidden="true" />
                  <div>
                    <h3>{draft.company}</h3>
                    <p>{draft.subject || t('coldEmail.openDraft')}</p>
                  </div>
                </Link>
                <div className="hm-dash__card-meta">
                  <Link href={`/dashboard/outreach/compose?${params.toString()}`}>
                    {t('coldEmail.openDraft')}
                  </Link>
                  <button
                    type="button"
                    className="hm-dash__icon-btn"
                    aria-label={t('coldEmail.delete')}
                    disabled={deletingKey === draft.companyKey}
                    onClick={() => void removeDraft(draft)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
