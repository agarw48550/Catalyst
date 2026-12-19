'use client'

import { useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import type { ResumeOutputLanguage } from '@/lib/validations'

type Turn = { role: 'interviewer' | 'candidate'; text: string }

export function TextInterview({
  applicationId,
  jobRole,
  company,
  language,
  onExit,
}: {
  applicationId: string
  jobRole: string
  company: string
  language: ResumeOutputLanguage
  onExit: () => void
}) {
  const { t } = useLanguage()
  const [history, setHistory] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)

  async function send(message: string) {
    const trimmed = message.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError(null)
    const nextHistory = started
      ? [...history, { role: 'candidate' as const, text: trimmed }]
      : history
    if (started) {
      setHistory(nextHistory)
      setDraft('')
    }
    try {
      const res = await fetch('/api/interview/text-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId,
          message: started ? trimmed : 'Please start the interview.',
          history: started ? nextHistory.slice(0, -1) : [],
          language,
        }),
        signal: AbortSignal.timeout(25_000),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.TEXT_INTERVIEW_FAILED'))
      }
      const reply = String(payload.reply || '').trim()
      if (!reply) throw new Error(t('apiError.TEXT_INTERVIEW_FAILED'))
      setHistory((current) =>
        started
          ? [...current, { role: 'interviewer', text: reply }]
          : [{ role: 'interviewer', text: reply }]
      )
      setStarted(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('apiError.TEXT_INTERVIEW_FAILED'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{t('interview.textTitle')}</h3>
          <p className="text-sm text-muted-foreground">
            {jobRole}
            {company ? ` — ${company}` : ''}
          </p>
        </div>
        <button type="button" className="hm-btn" onClick={onExit}>
          {t('interview.exitText')}
        </button>
      </div>

      {!started ? (
        <button
          type="button"
          className="hm-btn hm-btn--primary"
          disabled={busy}
          onClick={() => void send('start')}
        >
          {busy ? t('interview.textStarting') : t('interview.startText')}
        </button>
      ) : null}

      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-4" aria-live="polite">
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('interview.textEmpty')}</p>
        ) : (
          history.map((turn, index) => (
            <div key={`${turn.role}-${index}`} className="text-sm">
              <p className="font-semibold">
                {turn.role === 'interviewer' ? t('interview.interviewer') : t('interview.you')}
              </p>
              <p>{turn.text}</p>
            </div>
          ))
        )}
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {started ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void send(draft)
          }}
        >
          <label className="text-sm font-medium" htmlFor="text-interview-answer">
            {t('interview.yourAnswer')}
          </label>
          <textarea
            id="text-interview-answer"
            className="min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={busy}
            maxLength={4000}
          />
          <button type="submit" className="hm-btn hm-btn--primary" disabled={busy || !draft.trim()}>
            {busy ? t('interview.textThinking') : t('interview.sendAnswer')}
          </button>
        </form>
      ) : null}
    </div>
  )
}
