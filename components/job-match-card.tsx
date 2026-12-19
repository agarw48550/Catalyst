'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { seeListingLabel } from '@/lib/jobs/match-copy'

const JOB_TYPE_KEYS: Record<string, TranslationKey> = {
  full_time: 'jobs.type.full_time',
  'full-time': 'jobs.type.full_time',
  part_time: 'jobs.type.part_time',
  'part-time': 'jobs.type.part_time',
  contract: 'jobs.type.contract',
  internship: 'jobs.type.internship',
  job: 'jobs.poll.job',
}

const SOURCE_KEYS: Record<string, TranslationKey> = {
  jobicy: 'jobs.source.jobicy',
  adzuna: 'jobs.source.adzuna',
  jooble: 'jobs.source.jooble',
  web: 'jobs.source.web',
}

function displayCompanyLocation(match: JobMatchItem, lang: string): string {
  const seeListing = seeListingLabel(lang)
  const company =
    !match.company || /^see listing$/i.test(match.company.trim()) ? seeListing : match.company
  const location =
    !match.location || /^see listing$/i.test(match.location.trim()) ? '' : match.location
  return location ? `${company} · ${location}` : company
}

export function JobMatchCard({ match }: { match: JobMatchItem }) {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const typeKey = match.jobType ? JOB_TYPE_KEYS[match.jobType.toLowerCase()] : undefined
  const sourceKey = match.source ? SOURCE_KEYS[match.source.toLowerCase()] : undefined

  async function saveJob() {
    setSaving(true)
    setError(null)
    try {
      const description = [match.details, match.whySuggested, match.url].filter(Boolean).join('\n\n').slice(0, 20_000)
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobTitle: match.title,
          company: match.company,
          jobDescription: description || match.title,
          language: lang,
          listingKind: match.jobType?.toLowerCase().includes('intern') ? 'internship' : 'job',
          sourceUrl: match.url,
          resumeText: '',
        }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apps.createError'))
      }
      router.push(`/applications/${payload.application.id}`)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('apps.createError'))
      setSaving(false)
    }
  }

  return (
    <article className="hm-jobs__card">
      <div>
        <h3>{match.title}</h3>
        <p>{displayCompanyLocation(match, lang)}</p>
        <div className="hm-jobs__chips">
          {match.jobType ? <span>{typeKey ? t(typeKey) : match.jobType}</span> : null}
          {match.source ? <span>{sourceKey ? t(sourceKey) : match.source}</span> : null}
        </div>
      </div>
      <div className="hm-jobs__card-body">
        {match.details ? <p>{match.details}</p> : null}
        <div className="hm-jobs__meta-block">
          <p className="hm-jobs__meta-label">{t('jobs.whySuggested')}</p>
          <p>{match.whySuggested}</p>
        </div>
        <div className="hm-jobs__meta-block">
          <p className="hm-jobs__meta-label">{t('jobs.stepsTitle')}</p>
          <ol>
            {match.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        {error && (
          <p className="text-sm text-muted-foreground" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="hm-jobs__row-actions">
        <button type="button" className="hm-btn hm-btn--primary" onClick={saveJob} disabled={saving}>
          {saving ? t('apps.savingJob') : t('jobs.saveJob')}
        </button>
        <a href={match.url} target="_blank" rel="noreferrer" className="hm-btn">
          {t('jobs.apply')}
        </a>
      </div>
    </article>
  )
}
