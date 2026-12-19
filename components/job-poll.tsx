'use client'

import { useState } from 'react'
import { EXPERIENCE_LEVELS, WORKPLACES } from '@/lib/jobs/filters'
import type { JobPoll } from '@/lib/jobs/poll'
import { useLanguage } from '@/lib/i18n/context'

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

export function JobPollForm({
  onSubmit,
  busy,
}: {
  onSubmit: (poll: JobPoll) => void
  busy: boolean
}) {
  const { t, lang } = useLanguage()
  const [poll, setPoll] = useState<JobPoll>({ ...EMPTY, language: lang })
  const [more, setMore] = useState(false)

  function update<K extends keyof JobPoll>(key: K, value: JobPoll[K]) {
    setPoll((current) => ({ ...current, [key]: value }))
  }

  return (
    <form
      className="hm-jobs__form"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ ...poll, language: lang })
      }}
    >
      <fieldset>
        <legend>{t('jobs.poll.kind')}</legend>
        <label>
          <input type="radio" name="kind" checked={poll.kind === 'internship'} onChange={() => update('kind', 'internship')} />
          {t('jobs.poll.internship')}
        </label>
        <label>
          <input type="radio" name="kind" checked={poll.kind === 'job'} onChange={() => update('kind', 'job')} />
          {t('jobs.poll.job')}
        </label>
      </fieldset>

      <label htmlFor="jobs-field">
        {t('jobs.poll.field')}
        <input id="jobs-field" value={poll.field} onChange={(event) => update('field', event.target.value)} required minLength={2} />
      </label>
      <label htmlFor="jobs-location">
        {t('jobs.location')}
        <input id="jobs-location" value={poll.location} onChange={(event) => update('location', event.target.value)} />
      </label>
      <label htmlFor="jobs-skills">
        {t('jobs.poll.skills')}
        <input id="jobs-skills" value={poll.skills} onChange={(event) => update('skills', event.target.value)} />
      </label>

      <button type="button" className="hm-btn" onClick={() => setMore((value) => !value)} aria-expanded={more}>
        {t('jobs.moreFilters')}
      </button>

      {more && (
        <>
          <label>
            {t('jobs.workplace')}
            <select value={poll.workplace} onChange={(event) => update('workplace', event.target.value as JobPoll['workplace'])}>
              {WORKPLACES.map((value) => <option key={value} value={value}>{t(`jobs.workplace.${value}` as never)}</option>)}
            </select>
          </label>
          <label>
            {t('jobs.experience')}
            <select value={poll.experience} onChange={(event) => update('experience', event.target.value as JobPoll['experience'])}>
              {EXPERIENCE_LEVELS.map((value) => <option key={value} value={value}>{t(`jobs.experience.${value}` as never)}</option>)}
            </select>
          </label>
          <label>
            {t('jobs.poll.timing')}
            <select value={poll.startTiming} onChange={(event) => update('startTiming', event.target.value as JobPoll['startTiming'])}>
              <option value="asap">{t('jobs.poll.asap')}</option>
              <option value="month">{t('jobs.poll.month')}</option>
              <option value="flexible">{t('jobs.poll.flexible')}</option>
            </select>
          </label>
        </>
      )}

      <button type="submit" className="hm-btn hm-btn--primary" disabled={busy}>
        {busy ? t('jobs.searching') : t('jobs.findMatches')}
      </button>
    </form>
  )
}
