'use client'

import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { useUser } from '@clerk/nextjs'
import { EXPERIENCE_LEVELS, WORKPLACES } from '@/lib/jobs/filters'
import type { JobPoll } from '@/lib/jobs/poll'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'

const TIMING = ['asap', 'month', 'flexible'] as const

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
  const { t, lang } = useLanguage()
  const { user } = useUser()
  const age = ageFromMetadata(user?.publicMetadata)
  const eligibility = eligibilityForAge(age)
  const poll = value
  const pollRef = useRef(poll)
  pollRef.current = poll
  const formRef = useRef<HTMLFormElement>(null)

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

  const resultMode =
    poll.resultMode || (age != null && age < 18 ? 'reach_out' : 'listings')

  function update<K extends keyof JobPoll>(key: K, next: JobPoll[K]) {
    const merged = { ...pollRef.current, [key]: next, language: lang }
    pollRef.current = merged
    onChange(merged)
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
      <label htmlFor="jobs-location">
        {t('jobs.location')}
        <input
          id="jobs-location"
          value={poll.location}
          onChange={(event) => update('location', event.target.value)}
          onKeyDown={onFieldKeyDown}
          placeholder={t('jobs.poll.locationPlaceholder')}
          autoComplete="off"
        />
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
            <span className="hm-choice__copy">{t('jobs.poll.reachOutHint')}</span>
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
