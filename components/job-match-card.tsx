'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { JobMatchItem } from '@/lib/jobs/match-schema'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import { buildCardCopy, listingSourceLabel } from '@/lib/jobs/card-copy'
import { formatPostedAgo } from '@/lib/jobs/listing-extract'
import { canonicalizeListingUrl } from '@/lib/jobs/listing-url'
import {
  isJobBoardName,
  isUnknownCompany,
  listingDisplayTitle,
  resolveCompanyName,
} from '@/lib/jobs/company-from-title'
import { inferListingJobType } from '@/lib/jobs/listing-kind'
import { safeHttpHref } from '@/lib/security/http-url'
import {
  employerFromGlassdoorUrl,
  employerFromInternSgUrl,
  employerFromLinkedInUrl,
} from '@/lib/jobs/employer-extract'
import { CompanyLogo } from '@/components/company-logo'
import { useToast } from '@/hooks/use-toast'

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

function displayCompany(match: JobMatchItem): string {
  const structured = resolveCompanyName({
    company: match.company,
    title: match.title,
    url: match.url,
  })
  if (structured) return structured
  for (const guess of [
    employerFromGlassdoorUrl(match.url),
    employerFromInternSgUrl(match.url),
    employerFromLinkedInUrl(match.url),
  ]) {
    if (!guess) continue
    const cleaned = resolveCompanyName({ company: guess, title: match.title })
    if (cleaned && !isJobBoardName(cleaned) && !isUnknownCompany(cleaned)) return cleaned
  }
  return ''
}

export function JobMatchCard({ match }: { match: JobMatchItem }) {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const company = displayCompany(match)
  const displayTitle = listingDisplayTitle(match.title)
  const listingUrl = safeHttpHref(canonicalizeListingUrl(match.url) || match.url)
  const location =
    !match.location || /^see listing$/i.test(match.location.trim()) ? '' : match.location
  const resolvedType =
    inferListingJobType({
      title: displayTitle,
      description: match.details || '',
      declared: match.jobType,
    }) || match.jobType
  const typeKey = resolvedType ? JOB_TYPE_KEYS[resolvedType.toLowerCase()] : undefined
  const details = match.details
  const matchLocation = match.location
  const datePosted = match.datePosted
  const copy = useMemo(
    () => buildCardCopy({ title: displayTitle, details, location: matchLocation }),
    [displayTitle, details, matchLocation]
  )
  const postedAgo = useMemo(
    () =>
      formatPostedAgo({
        datePosted,
        title: displayTitle,
        description: details,
      }),
    [datePosted, displayTitle, details]
  )
  const source = listingSourceLabel({ source: match.source, url: listingUrl || undefined, company })
  const sourceKey = SOURCE_KEYS[source.kind]
  const typeLabel = resolvedType
    ? typeKey
      ? t(typeKey)
      : resolvedType
    : /\bintern(?:ship)?\b/i.test(displayTitle)
      ? t('jobs.poll.internship')
      : t('jobs.poll.job')

  async function saveJob() {
    if (saved && savedId) {
      router.push(`/applications/${savedId}`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const description = [copy.full || copy.summary, match.whySuggested, listingUrl]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 20_000)
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobTitle: displayTitle,
          company: company || '',
          jobDescription: description || displayTitle,
          language: lang,
          listingKind:
            match.jobType?.toLowerCase().includes('intern') || match.title.toLowerCase().includes('intern')
              ? 'internship'
              : 'job',
          sourceUrl: listingUrl,
          resumeText: '',
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.SAVE_FAILED'))
      }
      const id = payload.application?.id as string | undefined
      setSaved(true)
      setSavedId(id || null)
      toast({
        title: t('jobs.savedToast'),
        description: company || displayTitle,
      })
      if (id) router.push(`/applications/${id}`)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('apiError.SAVE_FAILED'))
      setSaving(false)
    }
  }

  return (
    <article className={`hm-jobs__card${saved ? ' is-saved' : ''}`}>
      <div className="hm-jobs__identity">
        <CompanyLogo
          company={company || t('jobs.employerUnknown')}
          url={listingUrl || undefined}
          companyDomain={match.companyDomain}
        />
        <div>
          <h3>{displayTitle}</h3>
          <p>
            {company || t('jobs.employerUnknown')}
            {location ? ` · ${location}` : ''}
          </p>
          <div className="hm-jobs__chips">
            <span>{typeLabel}</span>
            {postedAgo ? <span>{postedAgo}</span> : null}
            {sourceKey ? (
              <span>{source.host ? `${t('jobs.listedOn')} ${source.host}` : t(sourceKey)}</span>
            ) : null}
            {match.linkUnverified && !/linkedin\.com\/jobs\/view\//i.test(listingUrl || '') ? (
              <span>{t('jobs.linkUnverified')}</span>
            ) : null}
            {saved ? <span>{t('jobs.savedState')}</span> : null}
          </div>
        </div>
      </div>
      <div className="hm-jobs__card-body">
        {copy.summary && !isUnknownCompany(copy.summary) && copy.summary !== match.title ? (
          <p className="hm-jobs__summary">{copy.summary}</p>
        ) : copy.summary ? (
          <p className="hm-jobs__summary">{copy.summary}</p>
        ) : null}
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
        {match.whySuggested.trim() ? (
          <div className="hm-jobs__meta-block">
            <p className="hm-jobs__meta-label">{t('jobs.whySuggested')}</p>
            <p>{match.whySuggested}</p>
          </div>
        ) : null}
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
          {saving ? t('apps.savingJob') : saved ? t('jobs.openSaved') : t('jobs.saveJob')}
        </button>
        {listingUrl ? (
          <a href={listingUrl} target="_blank" rel="noreferrer" className="hm-btn">
            {t('jobs.apply')}
          </a>
        ) : null}
      </div>
    </article>
  )
}
