'use client'

import { motion, useReducedMotion } from 'framer-motion'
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
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { ScrollReveal } from '@/components/scroll-reveal'

const PREFS_KEY = 'catalyst-job-preferences'

interface SearchResponse {
  ok: boolean
  jobs: JobListing[]
  page: number
  hasMore: boolean
  notice: JobSearchNotice
  adzunaConfigured: boolean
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
  experience: 'any',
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

function readPrefs(): Filters {
  if (typeof window === 'undefined') return EMPTY_FILTERS
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREFS_KEY) || '')
    return { ...EMPTY_FILTERS, ...saved, query: String(saved.query || ''), location: String(saved.location || '') }
  } catch {
    return EMPTY_FILTERS
  }
}

function workplaceLabel(job: JobListing, t: (key: TranslationKey) => string) {
  const key = job.workplace === 'unspecified' ? 'any' : job.workplace
  return t(`jobs.workplace.${key}` as TranslationKey)
}

export function JobResearch() {
  const { t, lang } = useLanguage()
  const reduce = useReducedMotion()
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState(1)
  const [jobs, setJobs] = useState<JobListing[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [notice, setNotice] = useState<JobSearchNotice>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [saved, setSaved] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [resumeText, setResumeText] = useState('')
  const [resumeNote, setResumeNote] = useState<string | null>(null)
  const [advice, setAdvice] = useState<string | null>(null)
  const [adviceError, setAdviceError] = useState<string | null>(null)
  const [advising, setAdvising] = useState(false)

  useEffect(() => {
    setFilters(readPrefs())
    setReady(true)
  }, [])

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setSaved(false)
    setFilters((current) => ({ ...current, [key]: value }))
  }

  function savePreferences() {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(filters))
    setSaved(true)
  }

  function clearFilters() {
    setFilters((current) => ({ ...EMPTY_FILTERS, query: current.query }))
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
      postedWithin: filters.postedWithin,
      page: String(nextPage),
    })
    if (filters.salaryMin) params.set('salaryMin', filters.salaryMin)
    if (filters.salaryMax) params.set('salaryMax', filters.salaryMax)

    try {
      const response = await fetch(`/api/jobs/search?${params.toString()}`)
      const payload = (await response.json()) as SearchResponse & { error?: string }
      if (!response.ok && !payload.notice) {
        throw new Error(payload.error || t('jobs.notice.error'))
      }
      setJobs(payload.jobs || [])
      setHasMore(Boolean(payload.hasMore))
      setNotice(payload.notice ?? (payload.ok ? null : 'error'))
      setPage(nextPage)
      if (!payload.ok) setSearchError(t('jobs.notice.error'))
    } catch (error: unknown) {
      setJobs([])
      setHasMore(false)
      setNotice('error')
      setSearchError(error instanceof Error ? error.message : t('jobs.notice.error'))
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
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || t('jobs.notice.advice_failed'))
      setAdvice(payload.advice)
    } catch (error: unknown) {
      setAdviceError(error instanceof Error ? error.message : t('jobs.notice.advice_failed'))
    } finally {
      setAdvising(false)
    }
  }

  const selected = jobs.find((job) => job.id === selectedId) || null
  const scoredJobs = useMemo(
    () =>
      jobs.map((job) => {
        const fit = computeKeywordFit({
          job,
          resumeText,
          query: filters.query,
        })
        return { job, fit, band: fitBand(fit.score) }
      }),
    [jobs, resumeText, filters.query]
  )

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
                <select value={filters.postedWithin} onChange={(event) => update('postedWithin', event.target.value as PostedWithin)}>
                  {POSTED_WITHIN.map((value) => (
                    <option key={value} value={value}>{t(`jobs.posted.${value}` as TranslationKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('jobs.salaryMin')}
                <input
                  inputMode="numeric"
                  value={filters.salaryMin}
                  onChange={(event) => update('salaryMin', event.target.value.replace(/[^\d]/g, ''))}
                />
              </label>
              <label>
                {t('jobs.salaryMax')}
                <input
                  inputMode="numeric"
                  value={filters.salaryMax}
                  onChange={(event) => update('salaryMax', event.target.value.replace(/[^\d]/g, ''))}
                />
              </label>
            </div>
            <p className="hm-jobs__hint">{t('jobs.salaryHint')}</p>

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

        {notice ? (
          <p
            className={`hm-jobs__notice${notice === 'error' ? ' hm-jobs__notice--error' : ''}`}
            role={notice === 'error' ? 'alert' : 'status'}
          >
            {t(NOTICE_KEYS[notice])}
          </p>
        ) : null}
        {searchError && notice !== 'error' ? (
          <p className="hm-jobs__notice hm-jobs__notice--error" role="alert">
            {searchError}
          </p>
        ) : null}

        <section className="hm-jobs__results" aria-busy={searching} aria-live="polite">
          <div className="hm-jobs__results-head">
            <div>
              <h2>{t('jobs.results')}</h2>
              <p>{t('jobs.fitHint')}</p>
            </div>
          </div>

          {searching ? (
            <div className="hm-jobs__state hm-jobs__state--loading" role="status">
              <p>{t('jobs.searching')}</p>
              <div className="hm-jobs__skeleton" />
              <div className="hm-jobs__skeleton" />
            </div>
          ) : null}

          {!searching && searched && jobs.length === 0 ? (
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
              {scoredJobs.map(({ job, fit, band }, index) => (
                <motion.li
                  key={job.id}
                  initial={reduce ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduce ? 0.01 : 0.35,
                    delay: reduce ? 0 : Math.min(index, 6) * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <article className={`hm-jobs__card${selectedId === job.id ? ' is-selected' : ''}`}>
                    <div className="hm-jobs__card-top">
                      <div>
                        <h3>{job.title}</h3>
                        <p className="hm-jobs__company">{job.company}</p>
                        <div className="hm-jobs__chips">
                          <span className="hm-jobs__chip hm-jobs__chip--mint">{job.location}</span>
                          <span className="hm-jobs__chip">{workplaceLabel(job, t)}</span>
                          {job.salary ? <span className="hm-jobs__chip hm-jobs__chip--pear">{job.salary}</span> : null}
                          {job.jobType ? <span className="hm-jobs__chip">{job.jobType}</span> : null}
                        </div>
                      </div>
                      <div className={`hm-jobs__fit hm-jobs__fit--${band}`} title={t('jobs.fitHint')}>
                        <strong>{fit.score || '—'}</strong>
                        <span>{t('jobs.fitLabel')}</span>
                      </div>
                    </div>
                    <div className="hm-jobs__card-body">
                      <p>{job.description.slice(0, 280)}{job.description.length > 280 ? '…' : ''}</p>
                      {selectedId === job.id ? (
                        <div className="hm-jobs__inline-advice" aria-live="polite">
                          {advising ? <p>{t('jobs.adviceLoading')}</p> : null}
                          {adviceError ? <p role="alert">{adviceError}</p> : null}
                          {advice ? <pre>{advice}</pre> : null}
                          {!advising && !advice && !adviceError ? <p>{t('jobs.adviceEmpty')}</p> : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="hm-jobs__row-actions">
                      <a className="hm-btn" href={job.url} target="_blank" rel="noreferrer">
                        {t('jobs.apply')}
                      </a>
                      <button
                        type="button"
                        className="hm-btn hm-btn--primary"
                        onClick={() => askAdvice(job)}
                        disabled={advising && selectedId === job.id}
                      >
                        {advising && selectedId === job.id ? t('jobs.adviceLoading') : t('jobs.advice')}
                      </button>
                      <p className="hm-jobs__source">
                        <a href={job.source === 'jobicy' ? 'https://jobicy.com' : job.url} target="_blank" rel="noreferrer">
                          {t(`jobs.source.${job.source}` as TranslationKey)}
                        </a>
                      </p>
                    </div>
                  </article>
                </motion.li>
              ))}
            </ol>
          ) : null}

          {!searching && jobs.length > 0 ? (
            <div className="hm-jobs__pager">
              <button type="button" className="hm-btn hm-btn--ghost" disabled={page <= 1 || searching} onClick={() => runSearch(null, page - 1)}>
                {t('jobs.pagePrev')}
              </button>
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
          {advice && !selectedId ? <div className="hm-jobs__advice-copy">{advice}</div> : null}
          <p className="hm-jobs__hint">{t('jobs.credit')}</p>
        </ScrollReveal>
      </div>
    </div>
  )
}
