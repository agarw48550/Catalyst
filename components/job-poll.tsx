'use client'

import { useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { EXPERIENCE_LEVELS, WORKPLACES } from '@/lib/jobs/filters'
import type { JobPoll } from '@/lib/jobs/poll'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'

const EMPTY: JobPoll = {
  kind: 'internship',
  field: '',
  location: '',
  workplace: 'any',
  experience: 'entry',
  skills: '',
  startTiming: 'flexible',
  language: 'en',
}

const TIMING = ['asap', 'month', 'flexible'] as const

export function JobPollForm({
  onSubmit,
  busy,
}: {
  onSubmit: (poll: JobPoll) => void
  busy: boolean
}) {
  const { t, lang } = useLanguage()
  const { user } = useUser()
  const eligibility = eligibilityForAge(ageFromMetadata(user?.publicMetadata))
  const [poll, setPoll] = useState<JobPoll>({ ...EMPTY, language: lang })

  const kindBlocked = useMemo(() => {
    if (!eligibility.ok) return true
    return poll.kind === 'job' ? !eligibility.canJob : !eligibility.canInternship
  }, [eligibility, poll.kind])

  function update<K extends keyof JobPoll>(key: K, value: JobPoll[K]) {
    setPoll((current) => ({ ...current, [key]: value }))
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
          <label className={`hm-choice__card${poll.kind === 'job' ? ' is-selected' : ''}${eligibility.canJob ? '' : ' is-disabled'}`}>
            <input
              type="radio"
              name="kind"
              checked={poll.kind === 'job'}
              disabled={!eligibility.canJob}
              onChange={() => update('kind', 'job')}
            />
            <span className="hm-choice__title">{t('jobs.poll.job')}</span>
            <span className="hm-choice__copy">
              {eligibility.canJob ? t('jobs.poll.jobHint') : t('eligibility.jobsNeedAdult')}
            </span>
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
          {WORKPLACES.map((value) => (
            <button
              key={value}
              type="button"
              className={`hm-chip${poll.workplace === value ? ' is-selected' : ''}`}
              aria-pressed={poll.workplace === value}
              onClick={() => update('workplace', value)}
            >
              {t(`jobs.workplace.${value}` as TranslationKey)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.experience')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.experience')}>
          {EXPERIENCE_LEVELS.map((value) => (
            <button
              key={value}
              type="button"
              className={`hm-chip${poll.experience === value ? ' is-selected' : ''}`}
              aria-pressed={poll.experience === value}
              onClick={() => update('experience', value)}
            >
              {t(`jobs.experience.${value}` as TranslationKey)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="hm-choice">
        <legend>{t('jobs.poll.timing')}</legend>
        <div className="hm-chip-row" role="radiogroup" aria-label={t('jobs.poll.timing')}>
          {TIMING.map((value) => (
            <button
              key={value}
              type="button"
              className={`hm-chip${poll.startTiming === value ? ' is-selected' : ''}`}
              aria-pressed={poll.startTiming === value}
              onClick={() => update('startTiming', value)}
            >
              {t(`jobs.poll.${value}` as TranslationKey)}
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
