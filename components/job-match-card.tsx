'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { seeListingLabel } from '@/lib/jobs/match-copy'
import { buildCardCopy, listingSourceLabel } from '@/lib/jobs/card-copy'
import { CompanyLogo } from '@/components/company-logo'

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
  const [expanded, setExpanded] = useState(false)
  const typeKey = match.jobType ? JOB_TYPE_KEYS[match.jobType.toLowerCase()] : undefined
  const copy = useMemo(
    () => buildCardCopy({ title: match.title, details: match.details, location: match.location }),
    [match.title, match.details, match.location]
  )
  const source = listingSourceLabel({ source: match.source, url: match.url, company: match.company })
  const sourceKey = SOURCE_KEYS[source.kind]
  const typeLabel = match.jobType
    ? typeKey
      ? t(typeKey)
      : match.jobType
    : match.title.toLowerCase().includes('intern')
      ? t('jobs.poll.internship')
      : t('jobs.poll.job')

  async function saveJob() {
    setSaving(true)
    setError(null)
    try {
      const description = [copy.full || copy.summary, match.whySuggested, match.url]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 20_000)
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobTitle: match.title,
          company: match.company,
          jobDescription: description || match.title,
          language: lang,
          listingKind: match.jobType?.toLowerCase().includes('intern') || match.title.toLowerCase().includes('intern')
            ? 'internship'
            : 'job',
          sourceUrl: match.url,
          resumeText: '',
        }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.SAVE_FAILED'))
      }
      router.push(`/applications/${payload.application.id}`)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('apiError.SAVE_FAILED'))
      setSaving(false)
    }
  }

  return (
    <article className="hm-jobs__card">
      <div className="hm-jobs__identity">
        <CompanyLogo company={match.company} url={match.url} />
        <div>
          <h3>{match.title}</h3>
          <p>{displayCompanyLocation(match, lang)}</p>
          <div className="hm-jobs__chips">
            <span>{typeLabel}</span>
            {sourceKey ? (
              <span>
                {source.host ? `${t('jobs.listedOn')} ${source.host}` : t(sourceKey)}
              </span>
            ) : null}
            {match.linkUnverified ? <span>{t('jobs.linkUnverified')}</span> : null}
          </div>
        </div>
      </div>
      <div className="hm-jobs__card-body">
        {copy.summary ? <p className="hm-jobs__summary">{copy.summary}</p> : null}
        {(copy.facts.dates.length > 0 || copy.facts.requirements.length > 0 || copy.facts.location) && (
          <ul className="hm-jobs__facts">
            {copy.facts.location ? <li>{copy.facts.location}</li> : null}
            {copy.facts.dates.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
            {copy.facts.requirements.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        )}
        {copy.full && copy.full.length > copy.summary.length + 40 ? (
          <button
            type="button"
            className="hm-btn hm-btn--ghost hm-jobs__more"
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded ? t('jobs.showLess') : t('jobs.showMore')}
          </button>
        ) : null}
        {expanded ? <p className="hm-jobs__full">{copy.full}</p> : null}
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
          <div className="hm-jobs__save-error" role="alert">
            <p>{error}</p>
            <button type="button" className="hm-btn" onClick={saveJob} disabled={saving}>
              {t('jobs.retrySave')}
            </button>
          </div>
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
