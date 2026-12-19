'use client'

import { useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import { JobPollForm } from '@/components/job-poll'
import { JobMatchCard } from '@/components/job-match-card'
import type { JobPoll } from '@/lib/jobs/poll'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'

export function JobResearch() {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [matches, setMatches] = useState<JobMatchItem[] | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])

  async function runMatch(poll: JobPoll) {
    setBusy(true)
    setErrorCode(null)
    setErrorText(null)
    setSuggestions([])
    try {
      const response = await fetch('/api/jobs/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poll),
      })
      const payload = await response.json()
      if (!response.ok) {
        if (isApiErrorCode(payload?.errorCode)) {
          setErrorCode(payload.errorCode)
        } else {
          setErrorText(resolveApiError(payload, t, 'apiError.JOB_MATCH_FAILED'))
        }
        setMatches(null)
        return
      }
      setMatches(payload.matches || [])
      setSuggestions(Array.isArray(payload.suggestions) ? payload.suggestions.map(String) : [])
    } catch (matchError: unknown) {
      setMatches(null)
      setSuggestions([])
      setErrorText(matchError instanceof Error ? matchError.message : t('jobs.notice.error'))
    } finally {
      setBusy(false)
    }
  }

  const error = errorCode
    ? t(`apiError.${errorCode}` as 'apiError.JOB_MATCH_FAILED')
    : errorText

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
            {error}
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
        {matches && matches.length === 0 && !busy && !error && (
          <div className="hm-jobs__empty">
            <h2>{t('jobs.emptyTitle')}</h2>
            <p>{t('jobs.empty')}</p>
            {suggestions.length > 0 && (
              <>
                <p>{t('jobs.emptySuggestions')}</p>
                <ul className="hm-jobs__suggestions">
                  {suggestions.map((suggestion) => (
                    <li key={suggestion}>{suggestion}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {matches && matches.length > 0 && !busy && (
          <>
            <h2>{t('jobs.results')}</h2>
            <div className="hm-jobs__list">
              {matches.map((match) => (
                <JobMatchCard key={match.url} match={match} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
