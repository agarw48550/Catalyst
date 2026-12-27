'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import {
  Briefcase,
  Loader2,
  ArrowRight,
  Plus,
  Search,
  Info,
  FileText,
  Mic2,
  Trash2,
} from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { ColdEmailDraftsPanel } from '@/components/cold-email-drafts-panel'
import { CompanyLogo } from '@/components/company-logo'
import { FollowUpsBanner } from '@/components/follow-ups-banner'
import { JobTrackerStatusControl } from '@/components/tracker-status-control'
import { isJobTrackerStatus } from '@/lib/tracker/status'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import { isUnknownCompany } from '@/lib/jobs/company-from-title'
import { useToast } from '@/hooks/use-toast'
import { ToastAction } from '@/components/ui/toast'
import { LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/translations'
import {
  buildSuggestedSearches,
  chipLabel,
  findSearchHref,
  readPreferredLocation,
  readRecentSearches,
  type DashboardSearchChip,
} from '@/lib/dashboard/search-chips'

interface ApplicationSummary {
  id: string
  job_title: string
  company: string
  job_description?: string | null
  language: string
  resume_text?: string | null
  listing_kind?: string | null
  source_url?: string | null
  updated_at?: string
  tracker_status?: string | null
  follow_up_at?: string | null
}

function isPausedNotice(errorCode: ApiErrorCode | null, message: string | null): boolean {
  if (errorCode === 'DATA_UNAVAILABLE') return true
  return Boolean(message && /temporarily unavailable|paused in this preview|cloud storage/i.test(message))
}

export default function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <DashboardPageInner user={null} isLoaded />
  }
  return <DashboardPageWithClerk />
}

function DashboardPageWithClerk() {
  const { user, isLoaded } = useUser()
  return <DashboardPageInner user={user} isLoaded={isLoaded} />
}

function DashboardPageInner({
  user,
  isLoaded,
}: {
  user:
    | {
        firstName?: string | null
        lastName?: string | null
        fullName?: string | null
        username?: string | null
        primaryEmailAddress?: { emailAddress?: string | null } | null
      }
    | null
    | undefined
  isLoaded: boolean
}) {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [recent, setRecent] = useState<DashboardSearchChip[]>([])
  const [preferredLocation, setPreferredLocation] = useState('')

  useEffect(() => {
    async function fetchApplications() {
      setLoading(true)
      setErrorCode(null)
      setErrorText(null)
      try {
        const res = await fetch('/api/applications')
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          if (isApiErrorCode(data?.errorCode)) {
            setErrorCode(data.errorCode)
          } else {
            setErrorText(resolveApiError(data, t, 'dash.loadError'))
          }
          setApplications([])
          return
        }
        setApplications(data.applications ?? [])
      } catch {
        setErrorText(t('dash.dataUnavailable'))
        setApplications([])
      } finally {
        setLoading(false)
      }
    }

    if (isLoaded && user) {
      fetchApplications()
    } else if (isLoaded) {
      setLoading(false)
    }
  }, [isLoaded, user, t])

  useEffect(() => {
    if (typeof window === 'undefined') return
    setRecent(readRecentSearches(window.localStorage))
    setPreferredLocation(readPreferredLocation(window.localStorage))
  }, [])

  const first = user?.firstName?.trim()
  const last = user?.lastName?.trim()
  const composedName = [first, last].filter(Boolean).join(' ')
  const displayName =
    user?.fullName?.trim() ||
    composedName ||
    first ||
    user?.primaryEmailAddress?.emailAddress?.split('@')[0] ||
    'there'

  const errorMessage = errorCode
    ? t(`apiError.${errorCode}` as 'apiError.DATA_UNAVAILABLE')
    : errorText
  const paused = isPausedNotice(errorCode, errorMessage)

  const resumeApp =
    applications.find((app) => !app.resume_text?.trim()) || applications[0] || null
  const interviewApp =
    applications.find((app) => Boolean(app.resume_text?.trim())) || applications[0] || null

  const resumeHref = resumeApp ? `/applications/${resumeApp.id}` : '/dashboard/new'
  const interviewHref = interviewApp
    ? `/applications/${interviewApp.id}?step=interview`
    : '/dashboard/new'

  async function removeApplication(id: string) {
    const snapshot = applications.find((app) => app.id === id)
    setRemovingId(id)
    try {
      const res = await fetch(`/api/applications/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(resolveApiError(payload, t, 'apps.removeError'))
      }
      setApplications((current) => current.filter((app) => app.id !== id))
      toast({
        title: t('apps.removedToast'),
        action: snapshot ? (
          <ToastAction
            altText={t('apps.undoRemove')}
            onClick={() => {
              void (async () => {
                const restore = await fetch('/api/applications', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    jobTitle: snapshot.job_title,
                    company: snapshot.company,
                    jobDescription: snapshot.job_description || snapshot.job_title,
                    language: snapshot.language,
                    listingKind: snapshot.listing_kind || 'internship',
                    sourceUrl: snapshot.source_url || undefined,
                    resumeText: snapshot.resume_text || '',
                  }),
                })
                if (!restore.ok) return
                const payload = await restore.json().catch(() => ({}))
                if (payload.application) {
                  setApplications((current) => [payload.application, ...current])
                }
              })()
            }}
          >
            {t('apps.undoRemove')}
          </ToastAction>
        ) : undefined,
      })
    } catch (err: unknown) {
      toast({
        title: t('apps.removeError'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'destructive',
      })
    } finally {
      setRemovingId(null)
    }
  }

  const suggested = useMemo(
    () =>
      buildSuggestedSearches({
        preferredLocation,
        recent,
        jobTitles: applications.map((app) => app.job_title),
      }),
    [preferredLocation, recent, applications]
  )

  if (!isLoaded) {
    return (
      <AppShell>
        <div className="hm-dash hm-dash--status" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p>{t('dash.opening')}</p>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <section className="hm-dash__hero">
        <div className="hm-dash__hero-copy">
          <p className="hm-dash__kicker">{t('apps.badge')}</p>
          <h1>
            {t('dash.welcome')}, {displayName}
          </h1>
          <p className="hm-dash__lead">{t('apps.dashboardDesc')}</p>
          <p className="hm-dash__note">{t('dash.savedNote')}</p>
        </div>
        <div className="hm-dash__actions">
          <Link href="/dashboard/find" className="hm-btn hm-btn--primary">
            <Search className="h-5 w-5" aria-hidden="true" />
            {t('dash.findJob')}
          </Link>
          <Link href="/dashboard/tracker" className="hm-btn">
            {t('tracker.viewBoard')}
          </Link>
          <Link href="/dashboard/new" className="hm-btn">
            <Plus className="h-5 w-5" aria-hidden="true" />
            {t('dash.addJob')}
          </Link>
        </div>
      </section>

      <FollowUpsBanner />

      <ol className="hm-dash__steps">
        <li>
          <Link href="/dashboard/find" className="hm-dash__step">
            <span className="hm-dash__step-title">{t('dash.stepFind')}</span>
            <span className="hm-dash__step-desc">{t('dash.stepFindDesc')}</span>
          </Link>
        </li>
        <li>
          <Link href={resumeHref} className="hm-dash__step">
            <span className="hm-dash__step-title">{t('dash.stepResume')}</span>
            <span className="hm-dash__step-desc">{t('dash.stepResumeDesc')}</span>
          </Link>
        </li>
        <li>
          <Link href={interviewHref} className="hm-dash__step">
            <span className="hm-dash__step-title">{t('dash.stepInterview')}</span>
            <span className="hm-dash__step-desc">{t('dash.stepInterviewDesc')}</span>
          </Link>
        </li>
      </ol>

      {errorMessage && (
        <div
          className={paused ? 'hm-dash__notice' : 'hm-dash__alert'}
          role={paused ? 'status' : 'alert'}
        >
          {paused ? <Info className="hm-dash__notice-icon" aria-hidden="true" /> : null}
          <p>{errorMessage}</p>
        </div>
      )}

      <ColdEmailDraftsPanel />

      <section className="hm-dash__panel" aria-labelledby="dash-saved-heading">
        <div className="hm-dash__panel-head">
          <h2 id="dash-saved-heading">{t('dash.savedHeading')}</h2>
        </div>

        {loading ? (
          <div className="hm-dash__empty hm-dash__empty--inline" role="status">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            <p>{t('dash.loading')}</p>
          </div>
        ) : applications.length > 0 ? (
          <div className="hm-dash__list">
            {applications.map((app) => {
              const hasResume = Boolean(app.resume_text?.trim())
              const companyLabel = isUnknownCompany(app.company)
                ? t('jobs.employerUnknown')
                : app.company
              return (
                <div key={app.id} className="hm-dash__card-wrap">
                  <Link href={`/applications/${app.id}`} className="hm-dash__card">
                    <div className="hm-dash__card-main">
                      <CompanyLogo company={companyLabel} url={app.source_url} />
                      <div>
                        <p className="hm-dash__kind">
                          {app.listing_kind === 'job' ? t('jobs.poll.job') : t('jobs.poll.internship')}
                        </p>
                        <h3>{app.job_title}</h3>
                        <p>{companyLabel}</p>
                      </div>
                    </div>
                    <div className="hm-dash__card-meta">
                      <span>{LANG_LABELS[app.language as Language] || app.language}</span>
                      <span>{hasResume ? t('dash.resumeReady') : t('dash.resumeNeeded')}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </Link>
                  <div className="hm-dash__card-actions hm-dash__card-actions--stack">
                    <JobTrackerStatusControl
                      value={
                        isJobTrackerStatus(app.tracker_status)
                          ? app.tracker_status
                          : 'saved'
                      }
                      followUpAt={app.follow_up_at}
                      onChange={async (next) => {
                        const response = await fetch(`/api/applications/${app.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(next),
                        })
                        if (!response.ok) return
                        const payload = await response.json()
                        const updated = payload.application as ApplicationSummary
                        setApplications((current) =>
                          current.map((row) =>
                            row.id === app.id
                              ? {
                                  ...row,
                                  tracker_status: updated.tracker_status,
                                  follow_up_at: updated.follow_up_at,
                                }
                              : row,
                          ),
                        )
                      }}
                    />
                    <button
                      type="button"
                      className="hm-btn hm-btn--ghost"
                      disabled={removingId === app.id}
                      onClick={() => void removeApplication(app.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {removingId === app.id ? t('apps.removing') : t('apps.removeJob')}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="hm-dash__empty">
            <div className="hm-dash__empty-art" aria-hidden="true">
              <Briefcase className="hm-dash__empty-icon" />
              <FileText />
              <Mic2 />
            </div>
            <h3>{t('apps.emptyTitle')}</h3>
            <p>{paused ? t('dash.emptyPaused') : t('apps.emptyDesc')}</p>
            <div className="hm-dash__actions">
              <Link href="/dashboard/find" className="hm-btn hm-btn--primary">
                <Search className="h-5 w-5" aria-hidden="true" />
                {t('dash.findJob')}
              </Link>
              <Link href="/dashboard/new" className="hm-btn">
                <Plus className="h-5 w-5" aria-hidden="true" />
                {t('dash.addJob')}
              </Link>
            </div>
          </div>
        )}
      </section>

      {recent.length > 0 ? (
        <section className="hm-dash__panel" aria-labelledby="dash-recent-heading">
          <div className="hm-dash__panel-head">
            <h2 id="dash-recent-heading">{t('dash.recentSearches')}</h2>
          </div>
          <ul className="hm-dash__chips">
            {recent.map((chip) => (
              <li key={`recent-${chip.field}-${chip.location}`}>
                <Link href={findSearchHref(chip)} className="hm-dash__chip">
                  {chipLabel(chip)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {suggested.length > 0 ? (
        <section className="hm-dash__panel" aria-labelledby="dash-suggested-heading">
          <div className="hm-dash__panel-head">
            <h2 id="dash-suggested-heading">{t('dash.suggestedSearches')}</h2>
            <p>{t('dash.suggestedLead')}</p>
          </div>
          <ul className="hm-dash__chips">
            {suggested.map((chip) => (
              <li key={`suggested-${chip.field}-${chip.location}`}>
                <Link href={findSearchHref(chip)} className="hm-dash__chip hm-dash__chip--suggest">
                  {chipLabel(chip)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </AppShell>
  )
}
