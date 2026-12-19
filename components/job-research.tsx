'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLanguage } from '@/lib/i18n/context'
import { JobPollForm } from '@/components/job-poll'
import { JobMatchCard } from '@/components/job-match-card'
import { applySuggestionToPoll } from '@/lib/jobs/aggregate'
import type { JobPoll } from '@/lib/jobs/poll'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import { pushRecentSearch } from '@/lib/dashboard/search-chips'

const EMPTY_POLL: JobPoll = {
  kind: 'internship',
  field: '',
  location: '',
  workplace: 'any',
  experience: 'entry',
  skills: '',
  startTiming: 'flexible',
  language: 'en',
}

type SearchStage = 'sources' | 'refine' | 'rank' | null

function pollFromSearchParams(params: URLSearchParams, language: JobPoll['language']): JobPoll {
  const field = (params.get('field') || '').trim().slice(0, 120)
  const location = (params.get('location') || '').trim().slice(0, 80)
  const kind = params.get('kind') === 'job' ? 'job' : 'internship'
  const workplace =
    /\bremote\b/i.test(location) || params.get('workplace') === 'remote' ? 'remote' : 'any'
  return {
    ...EMPTY_POLL,
    kind,
    field,
    location,
    workplace,
    language,
  }
}

export function JobResearch() {
  const { t, lang } = useLanguage()
  const searchParams = useSearchParams()
  const [poll, setPoll] = useState<JobPoll>(() => pollFromSearchParams(searchParams, lang))
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<SearchStage>(null)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [matches, setMatches] = useState<JobMatchItem[] | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])

  useEffect(() => {
    const next = pollFromSearchParams(searchParams, lang)
    if (next.field) setPoll(next)
  }, [searchParams, lang])

  async function runMatch(nextPoll: JobPoll) {
    const requestPoll = { ...nextPoll, language: lang }
    setPoll(requestPoll)
    setBusy(true)
    setStage('sources')
    setErrorCode(null)
    setErrorText(null)
    setSuggestions([])
    if (typeof window !== 'undefined' && requestPoll.field.trim().length >= 2) {
      pushRecentSearch(
        {
          field: requestPoll.field,
          location: requestPoll.location,
          kind: requestPoll.kind,
        },
        window.localStorage
      )
    }
    const refineTimer = window.setTimeout(() => setStage('refine'), 4_000)
    const rankTimer = window.setTimeout(() => setStage('rank'), 10_000)
    try {
      const response = await fetch('/api/jobs/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPoll),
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
      window.clearTimeout(refineTimer)
      window.clearTimeout(rankTimer)
      setStage(null)
      setBusy(false)
    }
  }

  function runSuggestion(suggestion: string) {
    const next = applySuggestionToPoll({ ...poll, language: lang }, suggestion)
    void runMatch(next)
  }

  const error = errorCode
    ? t(`apiError.${errorCode}` as 'apiError.JOB_MATCH_FAILED')
    : errorText

  const stageLabel =
    stage === 'sources'
      ? t('jobs.searchStage.sources')
      : stage === 'refine'
        ? t('jobs.searchStage.refine')
        : stage === 'rank'
          ? t('jobs.searchStage.rank')
          : t('jobs.searching')

  return (
    <div className="hm-jobs">
      <section className="hm-wrap">
        <div className="hm-page-hero hm-reveal">
          <h1>{t('jobs.title')}</h1>
          <p className="lead">{t('jobs.chooseFilters')}</p>
        </div>
        <JobPollForm value={poll} onChange={setPoll} onSubmit={runMatch} busy={busy} />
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
            <p>{stageLabel}</p>
          </div>
        )}
        {matches && matches.length === 0 && !busy && !error && (
          <div className="hm-jobs__empty">
            <h2>{t('jobs.emptyTitle')}</h2>
            <p>{t('jobs.empty')}</p>
            {suggestions.length > 0 && (
              <>
                <p>{t('jobs.emptySuggestions')}</p>
                <div className="hm-chip-row hm-jobs__suggestions" role="group" aria-label={t('jobs.emptySuggestions')}>
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="hm-chip"
                      disabled={busy}
                      onClick={() => runSuggestion(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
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
