'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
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
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'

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

  return (
    <div className="hm-jobs">
      <div className="hm-wrap">
        <header className="hm-page-hero">
          <h1>{t('jobs.title')}</h1>
          <p className="lead">{t('jobs.subtitle')}</p>
        </header>

        <form className="hm-jobs__form" onSubmit={(event) => runSearch(event, 1)}>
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

          <div className="hm-jobs__filters">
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
            <button type="submit" className="hm-btn hm-btn--primary" disabled={searching || !ready}>
              {searching ? t('jobs.searching') : t('jobs.search')}
            </button>
            <button type="button" className="hm-btn" onClick={savePreferences}>
              {t('jobs.save')}
            </button>
            <button type="button" className="hm-btn hm-btn--ghost" onClick={clearFilters}>
              {t('jobs.clear')}
            </button>
          </div>
          {saved ? <p className="hm-jobs__saved">{t('jobs.saved')}</p> : null}
        </form>

        {notice ? (
          <p className="hm-jobs__notice" role={notice === 'error' ? 'alert' : 'status'}>
            {t(NOTICE_KEYS[notice])}
          </p>
        ) : null}
        {searchError && notice !== 'error' ? <p role="alert">{searchError}</p> : null}

        <section className="hm-jobs__results" aria-busy={searching} aria-live="polite">
          <h2>{t('jobs.results')}</h2>
          {searched && jobs.length === 0 ? <p>{t('jobs.empty')}</p> : null}
          <ol>
            {jobs.map((job, index) => (
              <motion.li
                key={job.id}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduce ? 0.01 : 0.35, delay: reduce ? 0 : Math.min(index, 6) * 0.04, ease: [0.16, 1, 0.3, 1] }}
              >
                <article className={selectedId === job.id ? 'is-selected' : undefined}>
                  <div>
                    <h3>{job.title}</h3>
                    <p className="hm-jobs__company">{job.company}</p>
                    <dl>
                      <div>
                        <dt>{t('jobs.locationLabel')}</dt>
                        <dd>{job.location}</dd>
                      </div>
                      <div>
                        <dt>{t('jobs.workplaceLabel')}</dt>
                        <dd>{t(`jobs.workplace.${job.workplace === 'unspecified' ? 'any' : job.workplace}` as TranslationKey)}</dd>
                      </div>
                      {job.salary ? (
                        <div>
                          <dt>{t('jobs.salaryMin')}</dt>
                          <dd>{job.salary}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <p>{job.description.slice(0, 280)}</p>
                  </div>
                  <div className="hm-jobs__row-actions">
                    <a className="hm-btn" href={job.url} target="_blank" rel="noreferrer">
                      {t('jobs.apply')}
                    </a>
                    <button type="button" className="hm-btn hm-btn--primary" onClick={() => askAdvice(job)} disabled={advising && selectedId === job.id}>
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
          {jobs.length > 0 ? (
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

        <section className="hm-jobs__advice" aria-live="polite">
          <h2>{t('jobs.advice')}</h2>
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
          {adviceError ? <p role="alert">{adviceError}</p> : null}
          {advice ? <div className="hm-jobs__advice-copy">{advice}</div> : null}
          <p className="hm-jobs__hint">{t('jobs.credit')}</p>
        </section>
      </div>
    </div>
  )
}
