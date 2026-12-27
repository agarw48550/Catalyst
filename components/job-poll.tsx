'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useUser } from '@clerk/nextjs'
import { EXPERIENCE_LEVELS, POSTED_WITHIN, WORKPLACES } from '@/lib/jobs/filters'
import type { JobPoll } from '@/lib/jobs/poll'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'

const TIMING = ['asap', 'month', 'flexible'] as const
const LOCATION_STORAGE_KEY = 'catalyst.jobs.location'

type LocationSuggestion = {
  label: string
  city?: string
  region?: string
  country?: string
  countryCode?: string
}

export function JobPollForm({
  value,
  onChange,
  onSubmit,
  busy,
}: {
  value: JobPoll
  onChange: (poll: JobPoll) => void
  onSubmit: (poll: JobPoll) => void
  busy: boolean
}) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <JobPollFormInner
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        busy={busy}
        user={null}
      />
    )
  }
  return (
    <JobPollFormWithClerk
      value={value}
      onChange={onChange}
      onSubmit={onSubmit}
      busy={busy}
    />
  )
}

function JobPollFormWithClerk(props: {
  value: JobPoll
  onChange: (poll: JobPoll) => void
  onSubmit: (poll: JobPoll) => void
  busy: boolean
}) {
  const { user } = useUser()
  return <JobPollFormInner {...props} user={user} />
}

function JobPollFormInner({
  value,
  onChange,
  onSubmit,
  busy,
  user,
}: {
  value: JobPoll
  onChange: (poll: JobPoll) => void
  onSubmit: (poll: JobPoll) => void
  busy: boolean
  user: { publicMetadata?: Record<string, unknown> | null } | null | undefined
}) {
  const { t, lang } = useLanguage()
  const age = ageFromMetadata(user?.publicMetadata)
  const eligibility = eligibilityForAge(age)
  const poll = value
  const pollRef = useRef(poll)
  pollRef.current = poll
  const formRef = useRef<HTMLFormElement>(null)
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const [suggestOpen, setSuggestOpen] = useState(false)
  const suggestTimer = useRef<number | null>(null)
  const didHydrateLocation = useRef(false)

  const kindBlocked = useMemo(() => {
    if (!eligibility.ok) return true
    return poll.kind === 'job' ? !eligibility.canJob : !eligibility.canInternship
  }, [eligibility, poll.kind])

  const didSetYouthDefault = useRef(false)
  useEffect(() => {
    if (didSetYouthDefault.current) return
    if (age != null && age < 18 && pollRef.current.resultMode == null) {
      didSetYouthDefault.current = true
      onChange({ ...pollRef.current, resultMode: 'reach_out', language: lang })
    }
    // Only seed once when age becomes known; do not re-run on every poll edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [age, lang])

  useEffect(() => {
    if (didHydrateLocation.current) return
    didHydrateLocation.current = true
    if (pollRef.current.location?.trim()) return
    let cancelled = false
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(LOCATION_STORAGE_KEY) : null
    if (stored?.trim()) {
      update('location', stored.trim())
      return
    }
    void fetch('/api/jobs/location/resolve')
      .then(async (response) => {
        if (!response.ok || cancelled) return
        const payload = (await response.json()) as { location?: { label?: string } }
        const label = payload.location?.label?.trim()
        if (label && !pollRef.current.location?.trim()) {
          update('location', label)
          window.localStorage.setItem(LOCATION_STORAGE_KEY, label)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const resultMode =
    poll.resultMode || (age != null && age < 18 ? 'reach_out' : 'listings')

  function update<K extends keyof JobPoll>(key: K, next: JobPoll[K]) {
    const merged = { ...pollRef.current, [key]: next, language: lang }
    pollRef.current = merged
    onChange(merged)
    if (key === 'location' && typeof next === 'string' && typeof window !== 'undefined') {
      const label = next.trim()
      if (label) window.localStorage.setItem(LOCATION_STORAGE_KEY, label)
    }
  }

  function queueLocationSuggest(query: string) {
    if (suggestTimer.current) window.clearTimeout(suggestTimer.current)
    if (query.trim().length < 2) {
      setSuggestions([])
      setSuggestOpen(false)
      return
    }
    suggestTimer.current = window.setTimeout(() => {
      const q = query.trim()
      const loc = `${q} ${pollRef.current.location || ''}`.toLowerCase()
      const countryHint = /\bsingapore\b|\bsg\b/.test(loc)
        ? 'SG'
        : /\bindia\b|\bbengaluru\b|\bbangalore\b|\bchennai\b|\bmumbai\b|\bdelhi\b|\btamil\b|\bkarnataka\b/.test(loc)
          ? 'IN'
          : ''
      const countryParam = countryHint ? `&country=${countryHint}` : ''
      void fetch(`/api/jobs/location/suggest?q=${encodeURIComponent(q)}${countryParam}`)
        .then(async (response) => {
          if (!response.ok) return
          const payload = (await response.json()) as { suggestions?: LocationSuggestion[] }
          const next = Array.isArray(payload.suggestions) ? payload.suggestions : []
          setSuggestions(next)
          setSuggestOpen(next.length > 0)
        })
        .catch(() => undefined)
    }, 250)
  }

  function pickSuggestion(suggestion: LocationSuggestion) {
    update('location', suggestion.label)
    setSuggestions([])
    setSuggestOpen(false)
  }

  function submitCurrent(event?: { preventDefault(): void }) {
    event?.preventDefault()
    if (kindBlocked || busy) return
    const next = { ...pollRef.current, language: lang, resultMode }
    pollRef.current = next
    onChange(next)
    onSubmit(next)
  }

  function onFieldKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (kindBlocked || busy) return
    // Prefer native submit so required/minLength still apply.
    formRef.current?.requestSubmit()
  }

  if (!eligibility.ok) {
    return (
      <div className="hm-jobs__empty" role="status">
        <h2>{t('eligibility.ageRequired')}</h2>
        <p>{eligibility.reason === 'too_young' ? t('eligibility.tooYoung') : t('auth.ageLead')}</p>
      </div>
    )
  }

  return (
    <form
      ref={formRef}
      className="hm-jobs__form hm-jobs__panel"
      onSubmit={(event) => submitCurrent(event)}
    >
      <fieldset className="hm-choice">
        <legend>{t('jobs.poll.kind')}</legend>
        <p className="hm-choice__hint">{t('jobs.poll.pickKind')}</p>
        <div className="hm-choice__grid">
          <label className={`hm-choice__card${poll.kind === 'internship' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="kind"
              checked={poll.kind === 'internship'}
              onChange={() => update('kind', 'internship')}
            />
            <span className="hm-choice__title">{t('jobs.poll.internship')}</span>
            <span className="hm-choice__copy">{t('jobs.poll.internshipHint')}</span>
          </label>
          <label className={`hm-choice__card${poll.kind === 'job' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="kind"
              checked={poll.kind === 'job'}
              onChange={() => update('kind', 'job')}
            />
            <span className="hm-choice__title">{t('jobs.poll.job')}</span>
            <span className="hm-choice__copy">{t('jobs.poll.jobHint')}</span>
          </label>
        </div>
      </fieldset>

      <label htmlFor="jobs-field">
        {t('jobs.poll.field')}
        <input
          id="jobs-field"
          value={poll.field}
          onChange={(event) => update('field', event.target.value)}
          onKeyDown={onFieldKeyDown}
          placeholder={t('jobs.poll.fieldPlaceholder')}
          required
          minLength={2}
          autoComplete="off"
        />
      </label>
      <label htmlFor="jobs-location" className="hm-jobs__location">
        {t('jobs.location')}
        <input
          id="jobs-location"
          value={poll.location}
          onChange={(event) => {
            update('location', event.target.value)
            queueLocationSuggest(event.target.value)
          }}
          onFocus={() => {
            if (suggestions.length > 0) setSuggestOpen(true)
          }}
          onBlur={() => {
            window.setTimeout(() => setSuggestOpen(false), 150)
          }}
          onKeyDown={onFieldKeyDown}
          placeholder={t('jobs.poll.locationPlaceholder')}
          autoComplete="off"
          role="combobox"
          aria-expanded={suggestOpen}
          aria-controls="jobs-location-suggestions"
          aria-autocomplete="list"
        />
        {suggestOpen && suggestions.length > 0 ? (
          <ul id="jobs-location-suggestions" className="hm-jobs__suggest" role="listbox">
            {suggestions.map((suggestion) => (
              <li key={suggestion.label} role="option">
                <button
                  type="button"
                  className="hm-jobs__suggest-item"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pickSuggestion(suggestion)}
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </label>
      <label htmlFor="jobs-skills">
        {t('jobs.poll.skills')}
        <input
          id="jobs-skills"
          value={poll.skills}
          onChange={(event) => update('skills', event.target.value)}
          onKeyDown={onFieldKeyDown}
          placeholder={t('jobs.poll.skillsPlaceholder')}
          autoComplete="off"
        />
      </label>

      <fieldset className="hm-choice">
        <legend>{t('jobs.workplace')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.workplace')}>
          {WORKPLACES.map((workplace) => (
            <button
              key={workplace}
              type="button"
              className={`hm-chip${poll.workplace === workplace ? ' is-selected' : ''}`}
              aria-pressed={poll.workplace === workplace}
              onClick={() => update('workplace', workplace)}
            >
              {t(`jobs.workplace.${workplace}` as TranslationKey)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.experience')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.experience')}>
          {EXPERIENCE_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              className={`hm-chip${poll.experience && poll.experience === level ? ' is-selected' : ''}`}
              aria-pressed={Boolean(poll.experience && poll.experience === level)}
              onClick={() => update('experience', level)}
            >
              {t(`jobs.experience.${level}` as TranslationKey)}
            </button>
          ))}
        </div>
        {age != null && age < 18 && (poll.experience === 'mid' || poll.experience === 'senior') ? (
          <p className="hm-choice__hint" role="status">
            {t('jobs.experience.youthEntryNote')}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.postedLabel')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.postedLabel')}>
          {POSTED_WITHIN.map((window) => (
            <button
              key={window}
              type="button"
              className={`hm-chip${(poll.postedWithin || 'any') === window ? ' is-selected' : ''}`}
              aria-pressed={(poll.postedWithin || 'any') === window}
              onClick={() => update('postedWithin', window)}
            >
              {t(`jobs.posted.${window}` as TranslationKey)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.poll.timing')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.poll.timing')}>
          {TIMING.map((timing) => (
            <button
              key={timing}
              type="button"
              className={`hm-chip${poll.startTiming && poll.startTiming === timing ? ' is-selected' : ''}`}
              aria-pressed={Boolean(poll.startTiming && poll.startTiming === timing)}
              onClick={() => update('startTiming', timing)}
            >
              {t(`jobs.poll.${timing}` as TranslationKey)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.poll.resultMode')}</legend>
        {age != null && age < 18 ? (
          <p className="hm-choice__hint">{t('jobs.poll.resultModeHint')}</p>
        ) : null}
        <div className="hm-choice__grid">
          <label className={`hm-choice__card${resultMode === 'reach_out' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="resultMode"
              checked={resultMode === 'reach_out'}
              onChange={() => update('resultMode', 'reach_out')}
            />
            <span className="hm-choice__title">{t('jobs.poll.reachOut')}</span>
            <span className="hm-choice__copy">
              {t(
                (age != null && age < 18
                  ? 'jobs.poll.reachOutHintYouth'
                  : 'jobs.poll.reachOutHintAdult') as TranslationKey,
              )}
            </span>
          </label>
          <label className={`hm-choice__card${resultMode === 'listings' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="resultMode"
              checked={resultMode === 'listings'}
              onChange={() => update('resultMode', 'listings')}
            />
            <span className="hm-choice__title">{t('jobs.poll.listings')}</span>
            <span className="hm-choice__copy">{t('jobs.poll.listingsHint')}</span>
          </label>
        </div>
      </fieldset>

      <button type="submit" className="hm-btn hm-btn--primary" disabled={busy || kindBlocked}>
        {busy
          ? t('jobs.searching')
          : resultMode === 'reach_out'
            ? t('jobs.findReachOut')
            : t('jobs.findMatches')}
      </button>
    </form>
  )
}
