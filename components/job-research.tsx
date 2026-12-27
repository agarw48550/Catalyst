'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import { useLanguage } from '@/lib/i18n/context'
import { JobPollForm } from '@/components/job-poll'
import { JobMatchCard } from '@/components/job-match-card'
import { OutreachCompanyCard } from '@/components/outreach-company-card'
import { applySuggestionToPoll } from '@/lib/jobs/listing-kind'
import type { JobPoll } from '@/lib/jobs/poll'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import type { OutreachCompany } from '@/lib/jobs/outreach-companies'
import { ageFromMetadata } from '@/lib/jobs/eligibility'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import { pushRecentSearch } from '@/lib/dashboard/search-chips'

const EMPTY_POLL: JobPoll = {
  kind: 'internship',
  field: '',
  location: '',
  workplace: 'any',
  skills: '',
  language: 'en',
}

type SearchStage = 'sources' | 'refine' | 'rank' | null

function pollFromSearchParams(params: URLSearchParams, language: JobPoll['language']): JobPoll {
  const field = (params.get('field') || '').trim().slice(0, 120)
  const location = (params.get('location') || '').trim().slice(0, 80)
  const kind = params.get('kind') === 'job' ? 'job' : 'internship'
  const workplace =
    /\bremote\b/i.test(location) || params.get('workplace') === 'remote' ? 'remote' : 'any'
  const modeParam = params.get('mode') || params.get('resultMode')
  const resultMode =
    modeParam === 'listings' ? 'listings' : modeParam === 'reach_out' ? 'reach_out' : undefined
  return {
    ...EMPTY_POLL,
    kind,
    field,
    location,
    workplace,
    language,
    resultMode,
  }
}

function preferLongerOutreach(
  previous: OutreachCompany[] | null | undefined,
  next: OutreachCompany[] | null | undefined
): OutreachCompany[] {
  const prevList = previous || []
  const nextList = next || []
  if (nextList.length >= prevList.length) return nextList
  if (prevList.length > 0) return prevList
  return nextList
}

export function JobResearch() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <JobResearchInner user={null} />
  }
  return <JobResearchWithClerk />
}

function JobResearchWithClerk() {
  const { user } = useUser()
  return <JobResearchInner user={user} />
}

function JobResearchInner({
  user,
}: {
  user: { publicMetadata?: Record<string, unknown> | null } | null | undefined
}) {
  const { t, lang } = useLanguage()
  const searchParams = useSearchParams()
  const age = ageFromMetadata(user?.publicMetadata)
  const [poll, setPoll] = useState<JobPoll>(() => pollFromSearchParams(searchParams, lang))
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<SearchStage>(null)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [matches, setMatches] = useState<JobMatchItem[] | null>(null)
  const [outreach, setOutreach] = useState<OutreachCompany[] | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [locationNote, setLocationNote] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const searchParamsKey = searchParams.toString()

  const autoRanKey = useRef<string | null>(null)

  useEffect(() => {
    const next = pollFromSearchParams(searchParams, lang)
    if (next.field) setPoll(next)
    // Only hydrate from the URL when the query string changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsKey, lang])

  useEffect(() => {
    const next = pollFromSearchParams(searchParams, lang)
    if (!next.field || next.field.trim().length < 2) return
    if (autoRanKey.current === searchParamsKey) return
    autoRanKey.current = searchParamsKey
    void runMatch(next)
    // Auto-run once after onboarding lands with field/location query params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsKey, lang, age])

  useEffect(() => {
    if (age != null && age < 18) {
      setPoll((current) =>
        current.resultMode == null ? { ...current, resultMode: 'reach_out' } : current
      )
    }
  }, [age])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  async function runMatch(nextPoll: JobPoll) {
    const mode =
      nextPoll.resultMode || (age != null && age < 18 ? 'reach_out' : 'listings')
    const requestPoll = { ...nextPoll, language: lang, resultMode: mode }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setPoll(requestPoll)
    setBusy(true)
    setStage('sources')
    setErrorCode(null)
    setErrorText(null)
    setSuggestions([])
    setLocationNote(null)
    setMatches(null)
    setOutreach(null)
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
    const refineTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) setStage('refine')
    }, 4_000)
    const rankTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) setStage('rank')
    }, 10_000)
    try {
      if (mode === 'reach_out') {
        const response = await fetch('/api/jobs/outreach', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/x-ndjson',
          },
          body: JSON.stringify(requestPoll),
          signal: controller.signal,
        })
        const contentType = response.headers.get('content-type') || ''
        if (contentType.includes('ndjson') && response.body) {
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          let donePayload: { companies?: OutreachCompany[]; error?: string } | null = null
          let bestOutreach: OutreachCompany[] = []
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''
            for (const line of lines) {
              if (!line.trim()) continue
              let event: {
                type?: string
                companies?: OutreachCompany[]
                error?: string
              }
              try {
                event = JSON.parse(line) as {
                  type?: string
                  companies?: OutreachCompany[]
                  error?: string
                }
              } catch {
                continue
              }
              if (event.type === 'partial' && Array.isArray(event.companies)) {
                bestOutreach = preferLongerOutreach(bestOutreach, event.companies)
                setOutreach(bestOutreach)
                setMatches(null)
              }
              if (event.type === 'done') donePayload = event
              if (event.type === 'error') {
                throw new Error(event.error || t('jobs.notice.error'))
              }
            }
          }
          if (!response.ok && !donePayload) {
            setErrorText(t('apiError.JOB_MATCH_FAILED'))
            setOutreach(bestOutreach.length > 0 ? bestOutreach : null)
            return
          }
          const finalList = preferLongerOutreach(bestOutreach, donePayload?.companies || [])
          setOutreach(finalList)
          setMatches(null)
          return
        }

        const payload = await response.json()
        if (!response.ok) {
          if (isApiErrorCode(payload?.errorCode)) setErrorCode(payload.errorCode)
          else setErrorText(resolveApiError(payload, t, 'apiError.JOB_MATCH_FAILED'))
          setOutreach(null)
          return
        }
        setOutreach(Array.isArray(payload.companies) ? payload.companies : [])
        setMatches(null)
        return
      }

      const response = await fetch('/api/jobs/match', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson',
        },
        body: JSON.stringify(requestPoll),
        signal: controller.signal,
      })
      const contentType = response.headers.get('content-type') || ''
      if (contentType.includes('ndjson') && response.body) {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let donePayload: {
          matches?: JobMatchItem[]
          suggestions?: unknown
          error?: string
          location?: { label?: string; widenNote?: string; widened?: boolean }
        } | null = null
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''
          for (const line of lines) {
            if (!line.trim()) continue
            let event: {
              type?: string
              matches?: JobMatchItem[]
              suggestions?: unknown
              error?: string
              location?: { label?: string; widenNote?: string; widened?: boolean }
            }
            try {
              event = JSON.parse(line) as {
                type?: string
                matches?: JobMatchItem[]
                suggestions?: unknown
                error?: string
                location?: { label?: string; widenNote?: string; widened?: boolean }
              }
            } catch {
              continue
            }
            if (event.type === 'partial' && Array.isArray(event.matches)) {
              setMatches(event.matches)
            }
            if (event.type === 'done') donePayload = event
            if (event.type === 'error') {
              throw new Error(event.error || t('jobs.notice.error'))
            }
          }
        }
        if (!response.ok && !donePayload) {
          setErrorText(t('apiError.JOB_MATCH_FAILED'))
          setMatches(null)
          return
        }
        setMatches(donePayload?.matches || [])
        setSuggestions(
          Array.isArray(donePayload?.suggestions) ? donePayload.suggestions.map(String) : []
        )
        const widen = donePayload?.location?.widenNote?.trim()
        const label = donePayload?.location?.label?.trim()
        setLocationNote(widen || (label ? `${t('jobs.locationSearchingIn')} ${label}` : null))
        if (label && typeof window !== 'undefined') {
          window.localStorage.setItem('catalyst.jobs.location', label)
        }
        return
      }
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
      const widen = payload.location?.widenNote?.trim()
      const label = payload.location?.label?.trim()
      setLocationNote(widen || (label ? `${t('jobs.locationSearchingIn')} ${label}` : null))
      if (label && typeof window !== 'undefined') {
        window.localStorage.setItem('catalyst.jobs.location', label)
      }
    } catch (matchError: unknown) {
      if (controller.signal.aborted) return
      setMatches(null)
      setOutreach(null)
      setSuggestions([])
      setErrorText(matchError instanceof Error ? matchError.message : t('jobs.notice.error'))
    } finally {
      window.clearTimeout(refineTimer)
      window.clearTimeout(rankTimer)
      if (!controller.signal.aborted) {
        setStage(null)
        setBusy(false)
      }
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

  const showingOutreach = outreach !== null
  const empty =
    !busy &&
    !error &&
    ((showingOutreach && outreach.length === 0) || (!showingOutreach && matches && matches.length === 0))

  return (
    <div className="hm-jobs">
      <section className="hm-wrap">
        <div className="hm-page-hero hm-reveal">
          <h1>{t('jobs.title')}</h1>
          <p className="lead">{t('jobs.chooseFilters')}</p>
        </div>
        <JobPollForm value={poll} onChange={setPoll} onSubmit={(next) => void runMatch(next)} busy={busy} />
        {error && (
          <p className="hm-jobs__error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="hm-wrap hm-jobs__results" aria-live="polite">
        {locationNote ? <p className="hm-jobs__location-note">{locationNote}</p> : null}
        {busy && !(matches && matches.length > 0) && !(outreach && outreach.length > 0) && (
          <div className="hm-jobs__loading" role="status">
            <h2>{t('jobs.searching')}</h2>
            <p>{stageLabel}</p>
            <div className="hm-jobs__results-skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        {empty && (
          <div className="hm-jobs__empty">
            <h2>{showingOutreach ? t('jobs.outreach.emptyTitle') : t('jobs.emptyTitle')}</h2>
            <p>
              {showingOutreach
                ? t('jobs.outreach.empty')
                : locationNote
                  ? `${t('jobs.empty')} ${locationNote}`
                  : t('jobs.empty')}
            </p>
            {suggestions.length > 0 && (
              <>
                <p>{t('jobs.emptySuggestions')}</p>
                <div
                  className="hm-chip-row hm-jobs__suggestions"
                  role="group"
                  aria-label={t('jobs.emptySuggestions')}
                >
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
        {outreach && outreach.length > 0 && (
          <>
            <h2>{t('jobs.outreach.results')}</h2>
            {searchParams.get('mode') === 'reach_out' || searchParams.get('resultMode') === 'reach_out' ? (
              <p className="hm-dash__note">{t('onboarding.landingLead')}</p>
            ) : null}
            <p className="hm-dash__note">
              {t(
                age != null && age < 18
                  ? 'jobs.outreach.resultsLeadYouth'
                  : 'jobs.outreach.resultsLeadAdult'
              )}
            </p>
            <div className="hm-jobs__list">
              {outreach.map((company) => (
                <OutreachCompanyCard
                  key={`${company.company}-${company.evidence.url}`}
                  company={company}
                />
              ))}
            </div>
          </>
        )}
        {matches && matches.length > 0 && (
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
