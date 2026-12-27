'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  EXPERIENCE_LEVELS,
  JOB_TYPES,
  POSTED_WITHIN,
  WORKPLACES,
  type ExperienceLevel,
  type JobListing,
  type JobSearchNotice,
  type JobType,
  type PostedWithin,
  type Workplace,
} from '@/lib/jobs/filters'
import { computeKeywordFit, fitBand } from '@/lib/jobs/fit'
import { formatPostedAgo } from '@/lib/jobs/listing-extract'
import { listingDisplayTitle } from '@/lib/jobs/company-from-title'
import { formatPublicCompanyName } from '@/lib/jobs/location-match'
import type { JobWidenNote } from '@/lib/jobs/widen-note'
import { translateWidenNotes } from '@/lib/jobs/widen-note'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { JobAdviceBlocks } from '@/components/job-advice-blocks'
import { ScrollReveal } from '@/components/scroll-reveal'
import { CompanyLogo } from '@/components/company-logo'
import { safeHttpHref } from '@/lib/security/http-url'

const PREFS_KEY = 'catalyst-job-preferences'
const LOCATION_STORAGE_KEY = 'catalyst-job-location'
const SEARCH_TIMEOUT_MS = 15_000
const ADVICE_TIMEOUT_MS = 25_000

interface SearchResponse {
  ok: boolean
  jobs: JobListing[]
  page: number
  hasMore: boolean
  total?: number
  entryCount?: number
  pageCount?: number
  notice: JobSearchNotice
  adzunaConfigured: boolean
  /** @deprecated Prefer widenNotes. */
  widenNote?: string | null
  kindNote?: string | null
  widenNotes?: JobWidenNote[] | null
  location?: {
    label?: string
    country?: string
    countryCode?: string
    currency?: string
    currencySymbol?: string
  }
}

interface Filters {
  query: string
  location: string
  workplace: Workplace
  jobType: JobType
  experience: ExperienceLevel
  salaryMin: string
  salaryMax: string
  postedWithin: PostedWithin
}

const EMPTY_FILTERS: Filters = {
  query: '',
  location: '',
  workplace: 'any',
  jobType: 'any',
  // Student-first default: surface entry/junior roles before senior stacks.
  experience: 'entry',
  salaryMin: '',
  salaryMax: '',
  postedWithin: 'any',
}

const NOTICE_KEYS: Record<Exclude<JobSearchNotice, null>, TranslationKey> = {
  remote_only: 'jobs.notice.remote_only',
  needs_adzuna: 'jobs.notice.needs_adzuna',
  mixed: 'jobs.notice.mixed',
  error: 'jobs.notice.error',
}

function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

function readPrefs(): Filters {
  if (typeof window === 'undefined') return EMPTY_FILTERS
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREFS_KEY) || '') as Partial<Filters>
    const storedLocation =
      String(saved.location || '').trim() ||
      window.localStorage.getItem(LOCATION_STORAGE_KEY)?.trim() ||
      ''
    return { ...EMPTY_FILTERS, ...saved, query: String(saved.query || ''), location: storedLocation }
  } catch {
    const stored = window.localStorage.getItem(LOCATION_STORAGE_KEY)?.trim() || ''
    return { ...EMPTY_FILTERS, location: stored }
  }
}

function workplaceLabel(job: JobListing, t: (key: TranslationKey) => string) {
  const key = job.workplace === 'unspecified' ? 'any' : job.workplace
  return t(`jobs.workplace.${key}` as TranslationKey)
}

function jobPostedTime(job: JobListing): number {
  if (!job.postedDate) return 0
  const stamp = Date.parse(job.postedDate)
  return Number.isNaN(stamp) ? 0 : stamp
}

function sourceLabel(source: string, t: (key: TranslationKey) => string) {
  const key = `jobs.source.${source}` as TranslationKey
  const label = t(key)
  if (label === key) return t('jobs.source.web')
  return label
}

export function PublicJobBoard() {
  const { t, lang } = useLanguage()
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState(1)
  const [jobs, setJobs] = useState<JobListing[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [notice, setNotice] = useState<JobSearchNotice>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [eligibilityBlocked, setEligibilityBlocked] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [adzunaConfigured, setAdzunaConfigured] = useState(true)
  const [countryCode, setCountryCode] = useState<string>('')
  const [currencyCode, setCurrencyCode] = useState('')
  const [widenNotes, setWidenNotes] = useState<JobWidenNote[] | null>(null)
  const [legacyWidenNote, setLegacyWidenNote] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const [entryCount, setEntryCount] = useState(0)
  const [pageCount, setPageCount] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [resumeText, setResumeText] = useState('')
  const [resumeNote, setResumeNote] = useState<string | null>(null)
  const [advice, setAdvice] = useState<string | null>(null)
  const [adviceError, setAdviceError] = useState<string | null>(null)
  const [advising, setAdvising] = useState(false)

  useEffect(() => {
    const prefs = readPrefs()
    setFilters(prefs)
    setReady(true)

    let cancelled = false
    const resolveUrl = prefs.location.trim()
      ? `/api/jobs/location/resolve?location=${encodeURIComponent(prefs.location.trim())}`
      : '/api/jobs/location/resolve'
    void fetch(resolveUrl)
      .then(async (response) => {
        if (!response.ok || cancelled) return
        const payload = (await response.json()) as {
          location?: {
            label?: string
            country?: string
            countryCode?: string
            currency?: string
            currencySymbol?: string
          }
        }
        const label = payload.location?.label?.trim()
        if (label && !prefs.location.trim()) {
          setFilters((current) =>
            current.location.trim() ? current : { ...current, location: label }
          )
          window.localStorage.setItem(LOCATION_STORAGE_KEY, label)
        }
        if (payload.location?.countryCode) setCountryCode(payload.location.countryCode)
        if (payload.location?.currency) setCurrencyCode(payload.location.currency)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const salaryFiltersDisabled = !adzunaConfigured
  const showNeedsAdzuna =
    !adzunaConfigured && (filters.workplace === 'onsite' || filters.workplace === 'hybrid')

  const localizedCountry = useMemo(() => {
    const code = (countryCode || 'OTHER').toUpperCase()
    const key = `jobs.country.${code}` as TranslationKey
    const label = t(key)
    return label === key ? code : label
  }, [countryCode, t])

  const localeVars = useMemo(
    () => ({ country: localizedCountry, currency: currencyCode || '—' }),
    [localizedCountry, currencyCode]
  )

  const salaryHintText = currencyCode
    ? fillTemplate(t('jobs.salaryHint'), localeVars)
    : t('jobs.salaryHintGeneric')

  const widenNoteText = useMemo(() => {
    if (widenNotes && widenNotes.length > 0) {
      return translateWidenNotes(widenNotes, (key) => t(key as TranslationKey), fillTemplate)
    }
    return legacyWidenNote
  }, [widenNotes, legacyWidenNote, t])

  function noticeText(key: Exclude<JobSearchNotice, null>) {
    return fillTemplate(t(NOTICE_KEYS[key]), localeVars)
  }

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setSaved(false)
    setFilters((current) => ({ ...current, [key]: value }))
    if (key === 'location' && typeof value === 'string') {
      const label = value.trim()
      if (label) window.localStorage.setItem(LOCATION_STORAGE_KEY, label)
    }
  }

  function savePreferences() {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(filters))
    if (filters.location.trim()) {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, filters.location.trim())
    }
    setSaved(true)
  }

  function clearFilters() {
    setFilters((current) => ({
      ...EMPTY_FILTERS,
      query: current.query,
      location: current.location,
    }))
    setSaved(false)
  }

  async function runSearch(event: FormEvent | null, nextPage = 1) {
    event?.preventDefault()
    setSearchError(null)
    setSearching(true)
    setSearched(true)
    setSelectedId(null)
    setAdvice(null)
    setAdviceError(null)
    const params = new URLSearchParams({
      query: filters.query,
      location: filters.location,
      workplace: filters.workplace,
      jobType: filters.jobType,
      experience: filters.experience,
      postedWithin: adzunaConfigured ? filters.postedWithin : 'any',
      page: String(nextPage),
    })
    if (adzunaConfigured && filters.salaryMin) params.set('salaryMin', filters.salaryMin)
    if (adzunaConfigured && filters.salaryMax) params.set('salaryMax', filters.salaryMax)

    try {
      const response = await fetch(`/api/jobs/search?${params.toString()}`, {
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      })
      const payload = (await response.json()) as SearchResponse & { error?: string }
      if (typeof payload.adzunaConfigured === 'boolean') {
        setAdzunaConfigured(payload.adzunaConfigured)
      }
      if (payload.location?.countryCode) setCountryCode(payload.location.countryCode)
      if (payload.location?.currency) setCurrencyCode(payload.location.currency)
      if (payload.location?.label && !filters.location.trim()) {
        setFilters((current) => ({ ...current, location: payload.location!.label! }))
      }
      if (Array.isArray(payload.widenNotes) && payload.widenNotes.length > 0) {
        setWidenNotes(payload.widenNotes)
        setLegacyWidenNote(null)
      } else {
        setWidenNotes(null)
        const legacy = [payload.widenNote, payload.kindNote].filter(Boolean).join(' ').trim()
        setLegacyWidenNote(legacy || null)
      }
      if (response.status === 403) {
        const message = String(payload.error || '')
        setEligibilityBlocked(
          /age|12|settings/i.test(message) ? message : t('eligibility.tooYoung'),
        )
        setJobs([])
        setHasMore(false)
        setTotal(0)
        setEntryCount(0)
        setPageCount(0)
        setNotice(null)
        setSearching(false)
        return
      }
      setEligibilityBlocked(null)
      if (!response.ok && !payload.notice) {
        throw new Error(payload.error || t('jobs.notice.error'))
      }
      setJobs(payload.jobs || [])
      setHasMore(Boolean(payload.hasMore))
      setTotal(typeof payload.total === 'number' ? payload.total : payload.jobs?.length || 0)
      setEntryCount(typeof payload.entryCount === 'number' ? payload.entryCount : 0)
      setPageCount(
        typeof payload.pageCount === 'number'
          ? payload.pageCount
          : payload.hasMore
            ? nextPage + 1
            : nextPage
      )
      setNotice(payload.notice ?? (payload.ok ? null : 'error'))
      setPage(nextPage)
      if (!payload.ok) setSearchError(t('jobs.notice.error'))
    } catch (error: unknown) {
      setJobs([])
      setHasMore(false)
      setTotal(0)
      setEntryCount(0)
      setPageCount(0)
      setWidenNotes(null)
      setLegacyWidenNote(null)
      setNotice('error')
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        setSearchError(t('jobs.searchTimeout'))
      } else {
        setSearchError(error instanceof Error ? error.message : t('jobs.notice.error'))
      }
    } finally {
      setSearching(false)
    }
  }

  async function loadResume() {
    setResumeNote(null)
    const response = await fetch('/api/jobs/resume')
    const payload = await response.json().catch(() => ({}))
    if (response.status === 401) {
      setResumeNote(t('jobs.resumeSignIn'))
      return
    }
    if (!response.ok) {
      setResumeNote(payload.error || t('jobs.resumeHint'))
      return
    }
    setResumeText(payload.resumeText || '')
  }

  async function askAdvice(job: JobListing) {
    setSelectedId(job.id)
    setAdvice(null)
    setAdviceError(null)
    setAdvising(true)
    try {
      const response = await fetch('/api/jobs/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(ADVICE_TIMEOUT_MS),
        body: JSON.stringify({
          language: lang,
          resumeText,
          preferences: {
            query: filters.query,
            location: filters.location,
            workplace: filters.workplace,
            jobType: filters.jobType,
            experience: filters.experience,
            salaryMin: filters.salaryMin ? Number(filters.salaryMin) : null,
            salaryMax: filters.salaryMax ? Number(filters.salaryMax) : null,
            postedWithin: filters.postedWithin,
            page,
          },
          job: {
            title: job.title,
            company: job.company,
            location: job.location,
            description: job.description,
            salary: job.salary,
          },
        }),
      })
      const payload = (await response.json()) as { advice?: string; error?: string; errorCode?: string }
      if (!response.ok) {
        throw new Error(payload.error || t('jobs.notice.advice_failed'))
      }
      setAdvice(payload.advice ?? null)
    } catch (error: unknown) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        setAdviceError(t('jobs.adviceTimeout'))
      } else {
        setAdviceError(error instanceof Error ? error.message : t('jobs.notice.advice_failed'))
      }
    } finally {
      setAdvising(false)
    }
  }

  const selected = jobs.find((job) => job.id === selectedId) || null
  const scoredJobs = useMemo(() => {
    const rows = jobs.map((job) => {
      const fit = computeKeywordFit({
        job,
        resumeText,
        query: filters.query,
      })
      return { job, fit, band: fitBand(fit.score) }
    })
    return rows.sort((a, b) => {
      if (b.fit.score !== a.fit.score) return b.fit.score - a.fit.score
      return jobPostedTime(b.job) - jobPostedTime(a.job)
    })
  }, [jobs, resumeText, filters.query])

  return (
    <div className="hm-jobs">
      <div className="hm-wrap hm-jobs__layout">
        <header className="hm-jobs__header hm-reveal">
          <h1 style={{ ['--i' as string]: 0 }}>{t('jobs.title')}</h1>
          <p className="lead" style={{ ['--i' as string]: 1 }}>
            {t('jobs.subtitle')}
          </p>
        </header>

        <ScrollReveal className="hm-jobs__panel" delay={40}>
          <div className="hm-jobs__panel-head">
            <div>
              <h2>{t('jobs.filtersTitle')}</h2>
              <p>{t('jobs.filtersLead')}</p>
            </div>
          </div>
          <form className="hm-jobs__form" onSubmit={(event) => runSearch(event, 1)}>
            <div className="hm-jobs__search-row">
              <div className="hm-jobs__primary">
                <label htmlFor="job-query">{t('jobs.queryLabel')}</label>
                <input
                  id="job-query"
                  name="query"
                  value={filters.query}
                  onChange={(event) => update('query', event.target.value)}
                  autoComplete="off"
                  required
                  minLength={2}
                />
              </div>
              <div className="hm-jobs__primary">
                <label htmlFor="job-location">{t('jobs.locationLabel')}</label>
                <input
                  id="job-location"
                  name="location"
                  value={filters.location}
                  onChange={(event) => update('location', event.target.value)}
                  autoComplete="off"
                  placeholder={t('jobs.poll.locationPlaceholder')}
                />
              </div>
              <button type="submit" className="hm-btn hm-btn--primary" disabled={searching || !ready}>
                {searching ? t('jobs.searching') : t('jobs.search')}
              </button>
            </div>

            <div className="hm-jobs__filters" aria-label={t('jobs.filtersTitle')}>
              <label>
                {t('jobs.workplaceLabel')}
                <select value={filters.workplace} onChange={(event) => update('workplace', event.target.value as Workplace)}>
                  {WORKPLACES.map((value) => (
                    <option key={value} value={value}>{t(`jobs.workplace.${value}` as TranslationKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('jobs.typeLabel')}
                <select value={filters.jobType} onChange={(event) => update('jobType', event.target.value as JobType)}>
                  {JOB_TYPES.map((value) => (
                    <option key={value} value={value}>{t(`jobs.type.${value}` as TranslationKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('jobs.experienceLabel')}
                <select value={filters.experience} onChange={(event) => update('experience', event.target.value as ExperienceLevel)}>
                  {EXPERIENCE_LEVELS.map((value) => (
                    <option key={value} value={value}>{t(`jobs.experience.${value}` as TranslationKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('jobs.postedLabel')}
                <select
                  value={filters.postedWithin}
                  disabled={salaryFiltersDisabled}
                  onChange={(event) => update('postedWithin', event.target.value as PostedWithin)}
                >
                  {POSTED_WITHIN.map((value) => (
                    <option key={value} value={value}>{t(`jobs.posted.${value}` as TranslationKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('jobs.salaryMin')}
                <input
                  inputMode="numeric"
                  disabled={salaryFiltersDisabled}
                  value={filters.salaryMin}
                  onChange={(event) => update('salaryMin', event.target.value.replace(/[^\d]/g, ''))}
                />
              </label>
              <label>
                {t('jobs.salaryMax')}
                <input
                  inputMode="numeric"
                  disabled={salaryFiltersDisabled}
                  value={filters.salaryMax}
                  onChange={(event) => update('salaryMax', event.target.value.replace(/[^\d]/g, ''))}
                />
              </label>
            </div>
            <p className="hm-jobs__hint">{salaryHintText}</p>

            <div className="hm-jobs__actions">
              <button type="button" className="hm-btn" onClick={savePreferences}>
                {t('jobs.save')}
              </button>
              <button type="button" className="hm-btn hm-btn--ghost" onClick={clearFilters}>
                {t('jobs.clear')}
              </button>
            </div>
            {saved ? <p className="hm-jobs__saved">{t('jobs.saved')}</p> : null}
          </form>
        </ScrollReveal>

        {showNeedsAdzuna ? (
          <p className="hm-jobs__notice" role="status">
            {noticeText('needs_adzuna')}
          </p>
        ) : null}
        {widenNoteText ? (
          <p className="hm-jobs__notice" role="status">
            {widenNoteText}
          </p>
        ) : null}
        {notice ? (
          <p
            className={`hm-jobs__notice${notice === 'error' ? ' hm-jobs__notice--error' : ''}`}
            role={notice === 'error' ? 'alert' : 'status'}
          >
            {noticeText(notice)}
          </p>
        ) : null}
        {searchError && notice !== 'error' ? (
          <p className="hm-jobs__notice hm-jobs__notice--error" role="alert">
            {searchError}
          </p>
        ) : null}

        <section className="hm-jobs__results" aria-busy={searching} aria-live="polite">
          {eligibilityBlocked ? (
            <div className="hm-jobs__empty" role="status">
              <h2>{t('eligibility.ageRequired')}</h2>
              <p>{eligibilityBlocked}</p>
              <p>
                <a href="/settings" className="hm-btn hm-btn--ghost">
                  {t('settings.badge')}
                </a>
              </p>
            </div>
          ) : null}
          <div className="hm-jobs__results-head">
            <div>
              <h2>{t('jobs.results')}</h2>
              <p>{t('jobs.fitHint')}</p>
              {!searching && searched && total > 0 && filters.experience === 'any' ? (
                <p className="hm-jobs__hint" role="status">
                  {fillTemplate(t('jobs.entryShare'), {
                    entryCount: String(entryCount),
                    total: String(total),
                  })}
                </p>
              ) : null}
            </div>
          </div>

          {searching ? (
            <div className="hm-jobs__state hm-jobs__state--loading" role="status">
              <p>{t('jobs.searching')}</p>
              <div className="hm-jobs__skeleton" />
              <div className="hm-jobs__skeleton" />
            </div>
          ) : null}

          {!eligibilityBlocked && !searching && !searched ? (
            <div className="hm-jobs__state" role="status">
              <h3>{t('jobs.idleTitle')}</h3>
              <p>{t('jobs.idle')}</p>
            </div>
          ) : null}

          {!eligibilityBlocked && !searching && searched && jobs.length === 0 ? (
            <div className="hm-jobs__state" role="status">
              <h3>{t('jobs.emptyTitle')}</h3>
              <p>{t('jobs.empty')}</p>
              <button type="button" className="hm-btn" onClick={() => runSearch(null, 1)}>
                {t('jobs.retry')}
              </button>
            </div>
          ) : null}

          {!searching && scoredJobs.length > 0 ? (
            <ol>
              {scoredJobs.map(({ job, fit, band }) => {
                const postedAgo = formatPostedAgo({
                  datePosted: job.postedDate || undefined,
                  description: job.description,
                  title: job.title,
                })
                return (
                <li key={job.id} className="hm-jobs__result">
                  <article className={`hm-jobs__card${selectedId === job.id ? ' is-selected' : ''}`}>
                    <div className="hm-jobs__card-top">
                      <div className="hm-jobs__identity">
                        <CompanyLogo company={job.company} url={job.url} />
                        <div>
                          <h3>{listingDisplayTitle(job.title)}</h3>
                          <p className="hm-jobs__company">
                            {formatPublicCompanyName(job.company) || job.company}
                          </p>
                          {job.linkUnverified && !/linkedin\.com\/jobs\/view\//i.test(job.url || '') ? (
                            <p className="hm-jobs__hint">{t('jobs.linkUnverified')}</p>
                          ) : null}
                          <div className="hm-jobs__chips">
                            <span className="hm-jobs__chip hm-jobs__chip--mint">{job.location}</span>
                            <span className="hm-jobs__chip">{workplaceLabel(job, t)}</span>
                            {postedAgo ? <span className="hm-jobs__chip">{postedAgo}</span> : null}
                            {job.salary ? <span className="hm-jobs__chip hm-jobs__chip--pear">{job.salary}</span> : null}
                            {job.jobType ? <span className="hm-jobs__chip">{job.jobType}</span> : null}
                          </div>
                        </div>
                      </div>
                      <div className={`hm-jobs__fit hm-jobs__fit--${band}`} title={t('jobs.fitHint')}>
                        <strong>{fit.score}</strong>
                        <span>{t('jobs.fitLabel')}</span>
                      </div>
                    </div>
                    <div className="hm-jobs__card-body">
                      <p>{job.description.slice(0, 280)}{job.description.length > 280 ? '…' : ''}</p>
                      {selectedId === job.id ? (
                        <div className="hm-jobs__inline-advice" aria-live="polite">
                          {advising ? <p>{t('jobs.adviceLoading')}</p> : null}
                          {adviceError ? (
                            <div>
                              <p role="alert">{adviceError}</p>
                              <button type="button" className="hm-btn" onClick={() => askAdvice(job)}>
                                {t('jobs.retry')}
                              </button>
                            </div>
                          ) : null}
                          {advice ? <JobAdviceBlocks advice={advice} /> : null}
                          {!advising && !advice && !adviceError ? <p>{t('jobs.adviceEmpty')}</p> : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="hm-jobs__row-actions">
                      {safeHttpHref(job.url) ? (
                        <a className="hm-btn" href={safeHttpHref(job.url)!} target="_blank" rel="noreferrer">
                          {t('jobs.apply')}
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="hm-btn hm-btn--primary"
                        onClick={() => askAdvice(job)}
                        disabled={advising && selectedId === job.id}
                      >
                        {advising && selectedId === job.id ? t('jobs.adviceLoading') : t('jobs.advice')}
                      </button>
                      <Link href="/auth/signup" prefetch={false} className="hm-btn">
                        {t('jobs.saveJob')}
                      </Link>
                      <p className="hm-jobs__source">
                        <span className="hm-jobs__hint">{t('jobs.saveSignIn')}</span>
                        <a
                          href={
                            job.source === 'jobicy'
                              ? 'https://jobicy.com'
                              : safeHttpHref(job.url) || '#'
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {sourceLabel(job.source, t)}
                        </a>
                      </p>
                    </div>
                  </article>
                </li>
              )})}
            </ol>
          ) : null}

          {!searching && jobs.length > 0 ? (
            <div className="hm-jobs__pager">
              <button type="button" className="hm-btn hm-btn--ghost" disabled={page <= 1 || searching} onClick={() => runSearch(null, page - 1)}>
                {t('jobs.pagePrev')}
              </button>
              <p className="hm-jobs__pager-status" role="status">
                {fillTemplate(t('jobs.pageStatus'), {
                  page: String(page),
                  pageCount: String(Math.max(pageCount, page)),
                  total: String(total),
                })}
              </p>
              <button type="button" className="hm-btn hm-btn--ghost" disabled={!hasMore || searching} onClick={() => runSearch(null, page + 1)}>
                {t('jobs.pageNext')}
              </button>
            </div>
          ) : null}
        </section>

        <ScrollReveal as="section" className="hm-jobs__advice" delay={80} aria-live="polite">
          <h2>{t('jobs.advicePanel')}</h2>
          <p>{t('jobs.adviceEmpty')}</p>
          <label htmlFor="job-resume">{t('jobs.resumeLabel')}</label>
          <textarea
            id="job-resume"
            value={resumeText}
            onChange={(event) => setResumeText(event.target.value)}
            rows={6}
          />
          <p className="hm-jobs__hint">{t('jobs.resumeHint')}</p>
          <button type="button" className="hm-btn" onClick={loadResume}>
            {t('jobs.loadResume')}
          </button>
          {resumeNote ? <p role="status">{resumeNote}</p> : null}
          {selected ? <p className="hm-jobs__company">{selected.title}</p> : null}
          {adviceError && selectedId ? null : adviceError ? <p role="alert">{adviceError}</p> : null}
          {advice && !selectedId ? <JobAdviceBlocks advice={advice} /> : null}
          <p className="hm-jobs__hint">{t('jobs.credit')}</p>
        </ScrollReveal>
      </div>
    </div>
  )
}
