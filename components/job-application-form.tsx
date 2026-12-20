'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RESUME_INPUT_MAX_CHARS, type JobApplicationLanguage } from '@/lib/validations'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

interface JobApplicationFormProps {
  onSuccess?: (applicationId: string) => void
}

export function JobApplicationForm({ onSuccess }: JobApplicationFormProps) {
  const { t, lang } = useLanguage()
  const router = useRouter()

  const [listingKind, setListingKind] = useState<'job' | 'internship'>('internship')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [language, setLanguage] = useState<JobApplicationLanguage>(lang)
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrorCode(null)
    setErrorText(null)

    try {
      const createRes = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobTitle,
          company,
          jobDescription,
          language,
          listingKind,
          resumeText: '',
        }),
      })

      if (!createRes.ok) {
        const payload = await createRes.json()
        if (isApiErrorCode(payload?.errorCode)) {
          setErrorCode(payload.errorCode)
        } else {
          setErrorText(resolveApiError(payload, t, 'apiError.SAVE_FAILED'))
        }
        setSubmitting(false)
        return
      }

      const { application } = await createRes.json()
      if (onSuccess) {
        onSuccess(application.id)
      } else {
        router.push(`/applications/${application.id}`)
      }
    } catch {
      setErrorText(t('apiError.SAVE_FAILED'))
      setSubmitting(false)
    }
  }

  const error = errorCode
    ? t(`apiError.${errorCode}` as 'apiError.DATA_UNAVAILABLE')
    : errorText

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{t('apps.createTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('apps.createDesc')}</p>
      </div>
        <form onSubmit={handleSubmit} className="space-y-5">
          <fieldset className="hm-choice">
            <legend>{t('apps.kindLabel')}</legend>
            <div className="hm-choice__grid">
              <label className={`hm-choice__card${listingKind === 'internship' ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="listingKind"
                  checked={listingKind === 'internship'}
                  onChange={() => setListingKind('internship')}
                />
                <span className="hm-choice__title">{t('jobs.poll.internship')}</span>
                <span className="hm-choice__copy">{t('jobs.poll.internshipHint')}</span>
              </label>
              <label className={`hm-choice__card${listingKind === 'job' ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="listingKind"
                  checked={listingKind === 'job'}
                  onChange={() => setListingKind('job')}
                />
                <span className="hm-choice__title">{t('jobs.poll.job')}</span>
                <span className="hm-choice__copy">{t('jobs.poll.jobHint')}</span>
              </label>
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="jobTitle">{t('resume.jobTitle')} *</Label>
              <Input id="jobTitle" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required disabled={submitting} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">{t('builder.company')} *</Label>
              <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} required disabled={submitting} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="language">{t('apps.interviewLanguage')}</Label>
            <select
              id="language"
              className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
              value={language}
              onChange={(e) => setLanguage(e.target.value as JobApplicationLanguage)}
              disabled={submitting}
            >
              {LANG_CYCLE.map((code) => (
                <option key={code} value={code}>{LANG_LABELS[code]}</option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{t('apps.preferredLanguageHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="jobDescription">{t('resume.jdLabel')} *</Label>
            <textarea
              id="jobDescription"
              className="min-h-[180px] w-full resize-y rounded-[var(--radius-input)] border bg-background p-3 text-sm"
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              maxLength={RESUME_INPUT_MAX_CHARS}
              required
              disabled={submitting}
            />
          </div>

          {error && (
            <div
              className={
                errorCode === 'DATA_UNAVAILABLE'
                  ? 'hm-dash__notice'
                  : 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
              }
              role={errorCode === 'DATA_UNAVAILABLE' ? 'status' : 'alert'}
            >
              <p className="m-0">{error}</p>
              {errorCode !== 'DATA_UNAVAILABLE' ? (
                <button type="submit" className="hm-btn mt-2" disabled={submitting}>
                  {t('jobs.retrySave')}
                </button>
              ) : null}
            </div>
          )}

          <Button type="submit" className="w-full font-bold" disabled={submitting}>
            {submitting ? t('apps.savingJob') : t('apps.saveJob')}
          </Button>
        </form>
    </div>
  )
}
