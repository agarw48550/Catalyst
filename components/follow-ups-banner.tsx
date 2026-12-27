'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import type { FollowUpItem } from '@/lib/tracker/status'
import { Button } from '@/components/ui/button'

export function FollowUpsBanner() {
  const { t } = useLanguage()
  const [dueCount, setDueCount] = useState(0)
  const [items, setItems] = useState<FollowUpItem[]>([])
  const [draft, setDraft] = useState<{ subject: string; body: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    void fetch('/api/tracker/follow-ups')
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json()
        setDueCount(Number(payload.dueCount) || 0)
        setItems(Array.isArray(payload.items) ? payload.items : [])
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function openDraft(item: FollowUpItem) {
    setBusyId(item.id)
    setDraft(null)
    try {
      const response = await fetch('/api/tracker/follow-ups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: item.kind, id: item.id, useAi: false }),
      })
      if (!response.ok) return
      const payload = await response.json()
      setDraft({ subject: String(payload.subject || ''), body: String(payload.body || '') })
    } finally {
      setBusyId(null)
    }
  }

  async function copyDraft() {
    if (!draft) return
    const text = `Subject: ${draft.subject}\n\n${draft.body}`
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  if (dueCount <= 0) return null

  const label =
    dueCount === 1
      ? t('tracker.followUpDueOne')
      : t('tracker.followUpDueMany').replace('{count}', String(dueCount))

  return (
    <section className="hm-dash__form-card hm-followups" aria-live="polite">
      <div className="hm-followups__head">
        <h2>{label}</h2>
        <Link href="/dashboard/tracker" className="hm-btn hm-btn--ghost">
          {t('tracker.viewBoard')}
        </Link>
      </div>
      <ul className="hm-followups__list">
        {items.slice(0, 5).map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <div>
              <p className="font-medium">
                {item.company}
                {item.title && item.kind === 'job' ? ` · ${item.title}` : ''}
              </p>
              <p className="hm-dash__note">{new Date(item.followUpAt).toLocaleDateString()}</p>
            </div>
            <div className="hm-followups__actions">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busyId === item.id}
                onClick={() => void openDraft(item)}
              >
                {t('tracker.followUpOpen')}
              </Button>
              <Link href={item.href} className="hm-btn hm-btn--ghost">
                {t('tracker.openItem')}
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {draft ? (
        <div className="hm-followups__draft" role="region" aria-label={t('tracker.followUpDraftTitle')}>
          <p className="font-medium">{t('tracker.followUpDraftTitle')}</p>
          <p className="text-sm font-semibold">{draft.subject}</p>
          <pre className="hm-followups__body">{draft.body}</pre>
          <Button type="button" size="sm" onClick={() => void copyDraft()}>
            {copied ? t('tracker.followUpCopied') : t('tracker.followUpCopy')}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
