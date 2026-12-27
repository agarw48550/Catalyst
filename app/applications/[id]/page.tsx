'use client'

import Link from 'next/link'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, Trash2 } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { JobResumeStep } from '@/components/job-resume-step'
import { LiveInterviewPanel } from '@/components/live-interview-panel'
import { ResumeTailorPanel } from '@/components/resume-tailor-panel'
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { JobApplicationLanguage } from '@/lib/validations'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isUnknownCompany } from '@/lib/jobs/company-from-title'
import { safeHttpHref } from '@/lib/security/http-url'
import { CompanyLogo } from '@/components/company-logo'
import { JobTrackerStatusControl } from '@/components/tracker-status-control'
import { isJobTrackerStatus } from '@/lib/tracker/status'
import { useToast } from '@/hooks/use-toast'
import { ToastAction } from '@/components/ui/toast'
import '@/app/marketing.css'

interface JobApplication {
  id: string
  job_title: string
  company: string
  job_description: string
  resume_text: string
  language: string
  source_url?: string | null
  tracker_status?: string | null
  follow_up_at?: string | null
}

type AppSection = 'resume' | 'review' | 'interview'

function ApplicationPageInner() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const id = params.id as string
  const { t } = useLanguage()
  const { toast } = useToast()
  const [application, setApplication] = useState<JobApplication | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [section, setSection] = useState<AppSection>('resume')
  const handleResumeSaved = useCallback((resumeText: string) => {
    setApplication((current) => (current ? { ...current, resume_text: resumeText } : current))
  }, [])

  useEffect(() => {
    async function fetchApplication() {
      try {
        const res = await fetch(`/api/applications/${id}`)
        if (!res.ok) {
          const payload = await res.json()
          throw new Error(resolveApiError(payload, t, 'apps.notFound'))
        }
        const data = await res.json()
        setApplication(data.application)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t('dash.loadError'))
      } finally {
        setLoading(false)
      }
    }

    fetchApplication()
  }, [id, t])

  useEffect(() => {
    if (loading || !application) return
    const step = searchParams.get('step')
    if (step === 'interview') setSection('interview')
    else if (step === 'review') setSection('review')
  }, [application, loading, searchParams])

  async function handleRemove() {
    if (!application) return
    const snapshot = application
    setRemoving(true)
    try {
      const res = await fetch(`/api/applications/${application.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(resolveApiError(payload, t, 'apps.removeError'))
      }
      toast({
        title: t('apps.removedToast'),
        action: (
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
                    sourceUrl: snapshot.source_url || undefined,
                    resumeText: snapshot.resume_text || '',
                  }),
                })
                if (!restore.ok) return
                const payload = await restore.json().catch(() => ({}))
                const restoredId = payload.application?.id as string | undefined
                if (restoredId) router.push(`/applications/${restoredId}`)
              })()
            }}
          >
            {t('apps.undoRemove')}
          </ToastAction>
        ),
      })
      router.push('/dashboard')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('apps.removeError'))
      setRemoving(false)
    }
  }

  async function handleLanguageChange(nextLanguage: JobApplicationLanguage) {
    if (!application || application.language === nextLanguage) return
    setSavingLanguage(true)
    try {
      const res = await fetch(`/api/applications/${application.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: nextLanguage }),
      })
      if (!res.ok) {
        const payload = await res.json()
        throw new Error(payload.error || t('apps.createError'))
      }
      const data = await res.json()
      setApplication(data.application)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('apps.createError'))
    } finally {
      setSavingLanguage(false)
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="hm-dash hm-dash--status" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p>{t('dash.loading')}</p>
        </div>
      </AppShell>
    )
  }

  if (error || !application) {
    return (
      <AppShell mainClassName="hm-wrap hm-dash">
        <section className="hm-dash__empty">
          <p className="hm-dash__alert" role="alert">
            {error || t('apps.notFound')}
          </p>
          <Button asChild className="mt-2">
            <Link href="/dashboard">{t('apps.backToDashboard')}</Link>
          </Button>
        </section>
      </AppShell>
    )
  }

  const hasResume = Boolean(application.resume_text?.trim())
  const companyLabel = isUnknownCompany(application.company)
    ? t('jobs.employerUnknown')
    : application.company
  const tabs: { id: AppSection; label: string; disabled?: boolean }[] = [
    { id: 'resume', label: t('apps.stepResume') },
    { id: 'review', label: t('apps.stepReview'), disabled: !hasResume },
    { id: 'interview', label: t('apps.stepInterview'), disabled: !hasResume },
  ]

  return (
    <AppShell>
      <div className="hm-dash__actions" style={{ justifyContent: 'space-between' }}>
        <Link href="/dashboard" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('apps.backToDashboard')}
        </Link>
        <button
          type="button"
          className="hm-btn hm-btn--ghost"
          disabled={removing}
          onClick={() => void handleRemove()}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {removing ? t('apps.removing') : t('apps.removeJob')}
        </button>
      </div>

      <section className="hm-dash__hero">
        <div>
          <div className="hm-jobs__identity">
            <CompanyLogo company={companyLabel} url={application.source_url} />
            <div>
              <h1>{application.job_title}</h1>
              <p className="hm-dash__lead">{companyLabel}</p>
            </div>
          </div>
          {safeHttpHref(application.source_url) && (
            <a
              href={safeHttpHref(application.source_url)!}
              target="_blank"
              rel="noreferrer"
              className="hm-dash__note"
              style={{ display: 'inline-block', textDecoration: 'underline' }}
            >
              {t('jobs.apply')}
            </a>
          )}
        </div>
      </section>

      <div className="hm-dash__form-card" style={{ marginTop: 0 }}>
        <JobTrackerStatusControl
          value={
            isJobTrackerStatus(application.tracker_status)
              ? application.tracker_status
              : 'saved'
          }
          followUpAt={application.follow_up_at}
          onChange={async (next) => {
            const res = await fetch(`/api/applications/${application.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(next),
            })
            if (!res.ok) {
              const payload = await res.json().catch(() => ({}))
              throw new Error(resolveApiError(payload, t, 'apps.createError'))
            }
            const data = await res.json()
            setApplication(data.application)
          }}
        />
      </div>

      <div className="hm-dash__form-card" style={{ marginTop: 0 }}>
        <Label htmlFor="applicationLanguage">{t('apps.applicationLanguage')}</Label>
        <select
          id="applicationLanguage"
          className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border px-3 text-sm"
          style={{
            marginTop: '0.5rem',
            background: 'var(--color-card)',
            color: 'var(--color-ink)',
            borderColor: 'var(--color-edge)',
          }}
          value={application.language}
          disabled={savingLanguage}
          onChange={(e) => handleLanguageChange(e.target.value as JobApplicationLanguage)}
        >
          {LANG_CYCLE.map((code) => (
            <option key={code} value={code}>
              {LANG_LABELS[code]}
            </option>
          ))}
        </select>
        <p className="hm-dash__note">
          {savingLanguage ? t('apps.savingLanguage') : t('apps.preferredLanguageHint')}
        </p>
      </div>

      <div className="hm-app-tabs" role="tablist" aria-label={t('apps.applicationSections')}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`app-tab-${tab.id}`}
            aria-selected={section === tab.id}
            aria-controls={`app-panel-${tab.id}`}
            className={`hm-app-tabs__tab${section === tab.id ? ' is-active' : ''}`}
            disabled={tab.disabled}
            onClick={() => setSection(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {!hasResume ? <p className="hm-dash__note">{t('apps.tabsNeedResume')}</p> : null}

      {section === 'resume' && (
        <section
          id="app-panel-resume"
          role="tabpanel"
          aria-labelledby="app-tab-resume"
          className="hm-dash__form-card"
          style={{ marginTop: 0, gap: 'var(--space-md)' }}
        >
          <h2 className="text-lg font-semibold">{t('apps.stepResume')}</h2>
          <JobResumeStep
            applicationId={application.id}
            initialResumeText={application.resume_text || ''}
            jobTitle={application.job_title}
            company={application.company}
            language={application.language as JobApplicationLanguage}
            onResumeSaved={handleResumeSaved}
            resumeOnly
          />
          {hasResume && (
            <Button type="button" className="w-full sm:w-auto" onClick={() => setSection('review')}>
              {t('apps.nextReview')}
            </Button>
          )}
        </section>
      )}

      {section === 'review' && hasResume && (
        <section
          id="app-panel-review"
          role="tabpanel"
          aria-labelledby="app-tab-review"
          className="hm-dash__form-card"
          style={{ marginTop: 0, gap: 'var(--space-md)' }}
        >
          <h2 className="text-lg font-semibold">{t('apps.stepReview')}</h2>
          <ResumeTailorPanel
            applicationId={application.id}
            initialResumeText={application.resume_text}
            jobTitle={application.job_title}
            company={application.company}
            defaultLanguage={application.language as JobApplicationLanguage}
            hideLanguagePicker
            onResumeSaved={handleResumeSaved}
          />
          <Button type="button" className="w-full sm:w-auto" onClick={() => setSection('interview')}>
            {t('apps.nextInterview')}
          </Button>
        </section>
      )}

      {section === 'interview' && (
        <section
          id="app-panel-interview"
          role="tabpanel"
          aria-labelledby="app-tab-interview"
          className="hm-dash__form-card"
          style={{ marginTop: 0, gap: 'var(--space-md)' }}
        >
          <h2 className="text-lg font-semibold">{t('apps.stepInterview')}</h2>
          {!hasResume ? (
            <p className="hm-dash__note">{t('apps.needResumeToInterview')}</p>
          ) : (
            <LiveInterviewPanel
              applicationId={application.id}
              jobTitle={application.job_title}
              company={companyLabel}
              defaultLanguage={application.language as JobApplicationLanguage}
              hideLanguagePicker
            />
          )}
        </section>
      )}
    </AppShell>
  )
}

export default function ApplicationPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="hm-dash hm-dash--status" role="status">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          </div>
        </AppShell>
      }
    >
      <ApplicationPageInner />
    </Suspense>
  )
}
