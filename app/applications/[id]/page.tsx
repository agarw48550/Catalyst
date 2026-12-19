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
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/translations'
import type { JobApplicationLanguage } from '@/lib/validations'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isUnknownCompany } from '@/lib/jobs/company-from-title'
import { CompanyLogo } from '@/components/company-logo'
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
}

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
  const [step, setStep] = useState<'resume' | 'interview'>(() =>
    searchParams.get('step') === 'interview' ? 'interview' : 'resume'
  )
  const handleResumeSaved = useCallback((resumeText: string) => {
    setApplication((current) => current ? { ...current, resume_text: resumeText } : current)
  }, [])

  useEffect(() => {
    if (searchParams.get('step') === 'interview') setStep('interview')
  }, [searchParams])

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
      <div className="hm-dash hm-dash--status" role="status">
        <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
        <p>{t('dash.loading')}</p>
      </div>
    )
  }

  if (error || !application) {
    return (
      <AppShell mainClassName="hm-wrap hm-dash">
        <section className="hm-dash__empty">
          <p className="hm-dash__alert" role="alert">{error || t('apps.notFound')}</p>
          <Button asChild className="mt-2">
            <Link href="/dashboard">{t('apps.backToDashboard')}</Link>
          </Button>
        </section>
      </AppShell>
    )
  }

  const appLanguage = application.language as Language
  const hasResume = Boolean(application.resume_text?.trim())
  const companyLabel = isUnknownCompany(application.company)
    ? t('jobs.employerUnknown')
    : application.company

  return (
    <AppShell>
      <div className="hm-dash__actions" style={{ justifyContent: 'space-between' }}>
        <Link href="/dashboard" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('apps.backToDashboard')}
        </Link>
        <button type="button" className="hm-btn hm-btn--ghost" disabled={removing} onClick={() => void handleRemove()}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {removing ? t('apps.removing') : t('apps.removeJob')}
        </button>
      </div>

      <section className="hm-dash__hero">
        <div>
          <p className="hm-dash__kicker">{LANG_LABELS[appLanguage] || application.language}</p>
          <div className="hm-jobs__identity">
            <CompanyLogo company={companyLabel} url={application.source_url} />
            <div>
              <h1>{application.job_title}</h1>
              <p className="hm-dash__lead">{companyLabel}</p>
            </div>
          </div>
          {application.source_url && (
            <a
              href={application.source_url}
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

      <ol className="hm-dash__steps">
        <li style={{ opacity: step === 'resume' ? 1 : 0.7 }}>{t('apps.stepResume')}</li>
        <li style={{ opacity: step === 'interview' ? 1 : 0.7 }}>{t('apps.stepInterview')}</li>
      </ol>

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
            <option key={code} value={code}>{LANG_LABELS[code]}</option>
          ))}
        </select>
        <p className="hm-dash__note">
          {savingLanguage ? t('apps.savingLanguage') : t('apps.preferredLanguageHint')}
        </p>
      </div>

      {step === 'resume' ? (
        <div className="hm-dash__form-card" style={{ marginTop: 0, gap: 'var(--space-md)' }}>
          <JobResumeStep
            applicationId={application.id}
            initialResumeText={application.resume_text || ''}
            jobTitle={application.job_title}
            company={application.company}
            language={application.language as JobApplicationLanguage}
            onResumeSaved={handleResumeSaved}
          />
          {!hasResume && (
            <p className="hm-dash__note">{t('apps.needResumeToInterview')}</p>
          )}
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={!hasResume}
            onClick={() => setStep('interview')}
          >
            {t('apps.nextInterview')}
          </Button>
        </div>
      ) : (
        <div className="hm-dash__form-card" style={{ marginTop: 0, gap: 'var(--space-md)' }}>
          <Button type="button" variant="outline" onClick={() => setStep('resume')}>
            {t('apps.stepResume')}
          </Button>
          <LiveInterviewPanel
            applicationId={application.id}
            jobTitle={application.job_title}
            company={companyLabel}
            defaultLanguage={application.language as JobApplicationLanguage}
          />
        </div>
      )}
    </AppShell>
  )
}

export default function ApplicationPage() {
  return (
    <Suspense
      fallback={
        <div className="hm-dash hm-dash--status" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
        </div>
      }
    >
      <ApplicationPageInner />
    </Suspense>
  )
}
