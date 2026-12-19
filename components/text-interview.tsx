'use client'

import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import type { ResumeOutputLanguage } from '@/lib/validations'
import type { InterviewReport } from '@/lib/interview/prompts'

type Turn = { role: 'interviewer' | 'candidate'; text: string }

const TEXT_TURN_TIMEOUT_MS = 45_000
const REPORT_TIMEOUT_MS = 40_000
const AUTO_OFFER_ANSWERS = 5

function isAbortOrTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return (
    error.name === 'AbortError' ||
    error.name === 'TimeoutError' ||
    /signal timed out|timed out|aborted|timeout/i.test(error.message)
  )
}

export function TextInterview({
  applicationId,
  jobRole,
  company,
  language,
  onExit,
  autoStart = true,
}: {
  applicationId: string
  jobRole: string
  company: string
  language: ResumeOutputLanguage
  onExit: () => void
  autoStart?: boolean
}) {
  const { t } = useLanguage()
  const [history, setHistory] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const [report, setReport] = useState<InterviewReport | null>(null)
  const [reportFallback, setReportFallback] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const autoStartedRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  const answerCount = history.filter((turn) => turn.role === 'candidate').length
  const canEnd = started && answerCount >= 1 && !report
  const offerEnd = canEnd && answerCount >= AUTO_OFFER_ANSWERS

  async function send(message: string, options: { kickoff?: boolean } = {}) {
    const trimmed = message.trim()
    const kickoff = Boolean(options.kickoff)
    if ((!trimmed && !kickoff) || busy || report) return
    setBusy(true)
    setError(null)
    const nextHistory = started
      ? [...history, { role: 'candidate' as const, text: trimmed }]
      : history
    if (started) {
      setHistory(nextHistory)
      setDraft('')
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const timer = window.setTimeout(() => controller.abort(), TEXT_TURN_TIMEOUT_MS)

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
        signal: controller.signal,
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
      if (controller.signal.aborted && isAbortOrTimeout(err)) {
        setError(t('interview.textTimeout'))
      } else if (isAbortOrTimeout(err)) {
        setError(t('interview.textTimeout'))
      } else if (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message)) {
        setError(t('interview.textFailed'))
      } else {
        setError(err instanceof Error ? err.message : t('apiError.TEXT_INTERVIEW_FAILED'))
      }
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === controller) abortRef.current = null
      setBusy(false)
    }
  }

  async function endAndGetFeedback() {
    if (!started || answerCount < 1 || reportLoading) return
    setReportLoading(true)
    setReportError(null)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS)
    try {
      const res = await fetch('/api/interview/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobTitle: jobRole,
          company,
          difficulty: 'normal',
          language,
          transcript: history.map((turn) => ({
            role: turn.role === 'interviewer' ? 'model' : 'user',
            text: turn.text,
          })),
        }),
        signal: controller.signal,
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.REPORT_FAILED'))
      }
      if (!payload.report) throw new Error(t('apiError.REPORT_FAILED'))
      setReport(payload.report as InterviewReport)
      setReportFallback(Boolean(payload.fallback))
    } catch (err: unknown) {
      if (isAbortOrTimeout(err)) {
        setReportError(t('interview.reportTimeout'))
      } else {
        setReportError(err instanceof Error ? err.message : t('apiError.REPORT_FAILED'))
      }
    } finally {
      window.clearTimeout(timer)
      setReportLoading(false)
    }
  }

  useEffect(() => {
    if (!autoStart) return
    if (autoStartedRef.current) return
    autoStartedRef.current = true
    void send('start', { kickoff: true })
    return () => {
      abortRef.current?.abort()
      autoStartedRef.current = false
    }
    // Kick off once when the panel opens — do not re-run on language flips mid-session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, applicationId])

  function retryStart() {
    setError(null)
    setStarted(false)
    setHistory([])
    setReport(null)
    setReportFallback(false)
    setReportError(null)
    void send('start', { kickoff: true })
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

      {!started && !busy && !error ? (
        <button
          type="button"
          className="hm-btn hm-btn--primary"
          onClick={() => void send('start', { kickoff: true })}
        >
          {t('interview.startText')}
        </button>
      ) : null}

      {busy && !started ? (
        <p className="text-sm text-muted-foreground" role="status">
          {t('interview.textStarting')}
        </p>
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
        <div className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          <p>{error}</p>
          <button type="button" className="hm-btn" onClick={retryStart} disabled={busy}>
            {t('interview.retry')}
          </button>
        </div>
      ) : null}

      {offerEnd && !report ? (
        <p className="rounded-xl border border-border/80 bg-muted/30 p-3 text-sm" role="status">
          {t('interview.endOffer')}
        </p>
      ) : null}

      {canEnd ? (
        <button
          type="button"
          className={`hm-btn${offerEnd ? ' hm-btn--primary' : ''}`}
          onClick={() => void endAndGetFeedback()}
          disabled={busy || reportLoading}
        >
          {reportLoading ? t('interview.generatingReport') : t('interview.endAndFeedback')}
        </button>
      ) : null}

      {reportError ? (
        <div className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          <p>{reportError}</p>
          <button type="button" className="hm-btn" onClick={() => void endAndGetFeedback()} disabled={reportLoading}>
            {t('interview.retry')}
          </button>
        </div>
      ) : null}

      {report ? (
        <div className="space-y-4 rounded-xl border border-border/80 bg-muted/30 p-5">
          <h4 className="text-lg font-bold tracking-tight">{t('interview.reportTitle')}</h4>
          {reportFallback ? (
            <div className="space-y-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm" role="status">
              <p>{t('interview.reportFallback')}</p>
              <button type="button" className="hm-btn" onClick={() => void endAndGetFeedback()} disabled={reportLoading}>
                {t('interview.retry')}
              </button>
            </div>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-sm text-muted-foreground leading-relaxed">{report.summary}</p>
            <span className="inline-flex shrink-0 items-center justify-center rounded-xl bg-primary/10 px-4 py-2 text-xl font-black text-primary">
              {report.overallScore}/100
            </span>
          </div>
          {report.topicsDiscussed.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">{t('interview.topics')}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {report.topicsDiscussed.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {report.strengths.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">{t('interview.strengths')}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {report.strengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {report.gaps.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">{t('interview.gaps')}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {report.gaps.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {report.improvements.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">{t('interview.improvements')}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {report.improvements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}

      {started && !report ? (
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
            disabled={busy || reportLoading}
            maxLength={4000}
          />
          <button type="submit" className="hm-btn hm-btn--primary" disabled={busy || reportLoading || !draft.trim()}>
            {busy ? t('interview.textThinking') : t('interview.sendAnswer')}
          </button>
        </form>
      ) : null}
    </div>
  )
}
