'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { JobResumeStep } from '@/components/job-resume-step'
import { LiveInterviewPanel } from '@/components/live-interview-panel'
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/translations'
import type { JobApplicationLanguage } from '@/lib/validations'
import { resolveApiError } from '@/lib/api/resolve-api-error'

interface JobApplication {
  id: string
  job_title: string
  company: string
  job_description: string
  resume_text: string
  language: string
  source_url?: string | null
}

export default function ApplicationPage() {
  const params = useParams()
  const id = params.id as string
  const { t } = useLanguage()
  const [application, setApplication] = useState<JobApplication | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [step, setStep] = useState<'resume' | 'interview'>('resume')
  const handleResumeSaved = useCallback((resumeText: string) => {
    setApplication((current) => current ? { ...current, resume_text: resumeText } : current)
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
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background" role="status">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">{t('dash.loading')}</p>
      </div>
    )
  }

  if (error || !application) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader />
        <main className="container mx-auto px-4 py-12 text-center">
          <p className="text-destructive">{error || t('apps.notFound')}</p>
          <Button asChild className="mt-4">
            <Link href="/dashboard">{t('apps.backToDashboard')}</Link>
          </Button>
        </main>
      </div>
    )
  }

  const appLanguage = application.language as Language
  const hasResume = Boolean(application.resume_text?.trim())

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main id="main-content" className="container mx-auto px-4 py-8">
        <Button asChild variant="ghost" className="mb-4 gap-2">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            {t('apps.backToDashboard')}
          </Link>
        </Button>

        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-black tracking-tight">{application.job_title}</h1>
            <span className="rounded-full bg-muted px-3 py-1 text-sm font-medium">
              {LANG_LABELS[appLanguage] || application.language}
            </span>
          </div>
          <p className="mt-1 text-lg text-muted-foreground">{application.company}</p>
          {application.source_url && (
            <a href={application.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">
              {t('jobs.apply')}
            </a>
          )}

          <ol className="mt-4 flex flex-wrap gap-3 text-sm">
            <li className={step === 'resume' ? 'font-semibold' : 'text-muted-foreground'}>1. {t('apps.stepResume')}</li>
            <li className={step === 'interview' ? 'font-semibold' : 'text-muted-foreground'}>2. {t('apps.stepInterview')}</li>
          </ol>

          <div className="mt-4 max-w-sm space-y-2">
            <Label htmlFor="applicationLanguage">{t('apps.applicationLanguage')}</Label>
            <select
              id="applicationLanguage"
              className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
              value={application.language}
              disabled={savingLanguage}
              onChange={(e) => handleLanguageChange(e.target.value as JobApplicationLanguage)}
            >
              {LANG_CYCLE.map((code) => (
                <option key={code} value={code}>{LANG_LABELS[code]}</option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {savingLanguage ? t('apps.savingLanguage') : t('apps.preferredLanguageHint')}
            </p>
          </div>
        </div>

        {step === 'resume' ? (
          <div className="space-y-6">
            <JobResumeStep
              applicationId={application.id}
              initialResumeText={application.resume_text || ''}
              jobTitle={application.job_title}
              company={application.company}
              language={application.language as JobApplicationLanguage}
              onResumeSaved={handleResumeSaved}
            />
            {!hasResume && (
              <p className="text-sm text-muted-foreground">{t('apps.needResumeToInterview')}</p>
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
          <div className="space-y-4">
            <Button type="button" variant="outline" onClick={() => setStep('resume')}>
              {t('apps.stepResume')}
            </Button>
            <LiveInterviewPanel
              applicationId={application.id}
              jobTitle={application.job_title}
              company={application.company}
              defaultLanguage={application.language as JobApplicationLanguage}
            />
          </div>
        )}
      </main>
    </div>
  )
}
