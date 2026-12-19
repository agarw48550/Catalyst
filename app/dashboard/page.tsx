'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { Briefcase, Loader2, ArrowRight, Plus, Search } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import { LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/translations'

interface ApplicationSummary {
  id: string
  job_title: string
  company: string
  language: string
  resume_text?: string | null
  listing_kind?: string | null
  updated_at?: string
}

export default function DashboardPage() {
  const { user, isLoaded } = useUser()
  const { t } = useLanguage()
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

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

  const first = user?.firstName?.trim()
  const last = user?.lastName?.trim()
  const composedName = [first, last].filter(Boolean).join(' ')
  const displayName =
    user?.fullName?.trim()
    || composedName
    || first
    || user?.primaryEmailAddress?.emailAddress?.split('@')[0]
    || 'there'

  const errorMessage = errorCode
    ? t(`apiError.${errorCode}` as 'apiError.DATA_UNAVAILABLE')
    : errorText

  if (!isLoaded) {
    return (
      <div className="hm-app-shell">
        <div className="hm-dash hm-dash--status" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p>{t('dash.opening')}</p>
        </div>
      </div>
    )
  }

  return (
    <AppShell>
      <section className="hm-dash__hero">
        <div>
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
          <Link href="/dashboard/new" className="hm-btn">
            <Plus className="h-5 w-5" aria-hidden="true" />
            {t('dash.addJob')}
          </Link>
        </div>
      </section>

      <ol className="hm-dash__steps">
        <li>{t('dash.stepFind')}</li>
        <li>{t('dash.stepResume')}</li>
        <li>{t('dash.stepInterview')}</li>
      </ol>

      {errorMessage && (
        <div
          className={
            errorCode === 'DATA_UNAVAILABLE' || /temporarily unavailable/i.test(errorMessage)
              ? 'hm-dash__notice'
              : 'hm-dash__alert'
          }
          role={
            errorCode === 'DATA_UNAVAILABLE' || /temporarily unavailable/i.test(errorMessage)
              ? 'status'
              : 'alert'
          }
        >
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="hm-dash__empty" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p>{t('dash.loading')}</p>
        </div>
      ) : applications.length === 0 && !errorMessage ? (
        <section className="hm-dash__empty">
          <Briefcase className="h-10 w-10" aria-hidden="true" />
          <h2>{t('apps.emptyTitle')}</h2>
          <p>{t('apps.emptyDesc')}</p>
          <div className="hm-dash__actions" style={{ marginTop: '0.5rem' }}>
            <Link href="/dashboard/find" className="hm-btn hm-btn--primary">
              <Search className="h-5 w-5" aria-hidden="true" />
              {t('dash.findJob')}
            </Link>
            <Link href="/dashboard/new" className="hm-btn">
              <Plus className="h-5 w-5" aria-hidden="true" />
              {t('dash.addJob')}
            </Link>
          </div>
        </section>
      ) : applications.length > 0 ? (
        <section className="hm-dash__list" aria-label={t('apps.badge')}>
          {applications.map((app) => {
            const hasResume = Boolean(app.resume_text?.trim())
            return (
              <Link key={app.id} href={`/applications/${app.id}`} className="hm-dash__card">
                <div>
                  <p className="hm-dash__kind">
                    {app.listing_kind === 'job' ? t('jobs.poll.job') : t('jobs.poll.internship')}
                  </p>
                  <h2>{app.job_title}</h2>
                  <p>{app.company}</p>
                </div>
                <div className="hm-dash__card-meta">
                  <span>{LANG_LABELS[app.language as Language] || app.language}</span>
                  <span>{hasResume ? t('dash.resumeReady') : t('dash.resumeNeeded')}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </div>
              </Link>
            )
          })}
        </section>
      ) : null}
    </AppShell>
  )
}
