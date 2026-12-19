'use client'

import { useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { JobPollForm } from '@/components/job-poll'
import { JobMatchCard } from '@/components/job-match-card'
import type { JobPoll } from '@/lib/jobs/poll'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { ScrollReveal } from '@/components/scroll-reveal'
import { resolveApiError } from '@/lib/api/resolve-api-error'

export function JobResearch() {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [matches, setMatches] = useState<JobMatchItem[] | null>(null)

  async function runMatch(poll: JobPoll) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/jobs/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poll),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.JOB_MATCH_FAILED'))
      }
      setMatches(payload.matches || [])
    } catch (matchError: unknown) {
      setMatches([])
      setError(matchError instanceof Error ? matchError.message : t('jobs.notice.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hm-jobs">
      <section className="hm-wrap">
        <div className="hm-page-hero hm-reveal">
          <h1>{t('jobs.title')}</h1>
          <p className="lead">{t('jobs.chooseFilters')}</p>
        </div>
        <JobPollForm onSubmit={runMatch} busy={busy} />
        {error && (
          <p className="hm-jobs__error" role="alert">
            {t('interview.error')}: {error}
          </p>
        )}
      </section>

      <section className="hm-wrap hm-jobs__results" aria-live="polite">
        {busy && (
          <div className="hm-jobs__loading" role="status">
            <h2>{t('jobs.searching')}</h2>
            <p>{t('jobs.filtersLead')}</p>
          </div>
        )}
        {matches && matches.length === 0 && !busy && (
          <div className="hm-jobs__empty">
            <h2>{t('jobs.emptyTitle')}</h2>
            <p>{t('jobs.empty')}</p>
          </div>
        )}
        {matches && matches.length > 0 && !busy && (
          <>
            <h2>{t('jobs.results')}</h2>
            <div className="hm-jobs__list">
              {matches.map((match) => (
                <ScrollReveal key={match.url}>
                  <JobMatchCard match={match} />
                </ScrollReveal>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
