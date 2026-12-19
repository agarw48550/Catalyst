'use client'

import { useMemo } from 'react'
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
  const eligibility = eligibilityForAge(ageFromMetadata(user?.publicMetadata))
  const poll = value

  const kindBlocked = useMemo(() => {
    if (!eligibility.ok) return true
    return poll.kind === 'job' ? !eligibility.canJob : !eligibility.canInternship
  }, [eligibility, poll.kind])

  function update<K extends keyof JobPoll>(key: K, next: JobPoll[K]) {
    onChange({ ...poll, [key]: next, language: lang })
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
      className="hm-jobs__form hm-jobs__panel"
      onSubmit={(event) => {
        event.preventDefault()
        if (kindBlocked) return
        onSubmit({ ...poll, language: lang })
      }}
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
          placeholder={t('jobs.poll.fieldPlaceholder')}
          required
          minLength={2}
        />
      </label>
      <label htmlFor="jobs-location">
        {t('jobs.location')}
        <input
          id="jobs-location"
          value={poll.location}
          onChange={(event) => update('location', event.target.value)}
          placeholder={t('jobs.poll.locationPlaceholder')}
        />
      </label>
      <label htmlFor="jobs-skills">
        {t('jobs.poll.skills')}
        <input
          id="jobs-skills"
          value={poll.skills}
          onChange={(event) => update('skills', event.target.value)}
          placeholder={t('jobs.poll.skillsPlaceholder')}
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

      <button type="submit" className="hm-btn hm-btn--primary" disabled={busy || kindBlocked}>
        {busy ? t('jobs.searching') : t('jobs.findMatches')}
      </button>
    </form>
  )
}
