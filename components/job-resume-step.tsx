'use client'

import { useEffect, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { LoadingBar } from '@/components/ui/loading-bar'
import { ResumeBuilderWizard } from '@/components/resume-builder-wizard'
import { ResumeTailorPanel } from '@/components/resume-tailor-panel'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { RESUME_INPUT_MAX_CHARS, type ResumeOutputLanguage } from '@/lib/validations'
import { useLanguage } from '@/lib/i18n/context'

export function JobResumeStep({
  applicationId,
  initialResumeText,
  jobTitle,
  company,
  language,
  onResumeSaved,
}: {
  applicationId: string
  initialResumeText: string
  jobTitle: string
  company: string
  language: ResumeOutputLanguage
  onResumeSaved: (resumeText: string) => void
}) {
  const { t } = useLanguage()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [resumeText, setResumeText] = useState(initialResumeText)
  const [savedResume, setSavedResume] = useState<string | null>(null)
  const [mode, setMode] = useState<'choose' | 'have' | 'build' | 'ready'>(
    initialResumeText.trim() ? 'ready' : 'choose',
  )
  const [pdfLoading, setPdfLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!initialResumeText.trim()) return
    setResumeText(initialResumeText)
    setMode('ready')
  }, [initialResumeText])

  useEffect(() => {
    if (initialResumeText.trim()) return
    void fetch('/api/jobs/resume')
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json()
        if (typeof payload.resumeText === 'string' && payload.resumeText.trim()) {
          setSavedResume(payload.resumeText)
        }
      })
      .catch(() => undefined)
  }, [initialResumeText])

  async function persistResume(text: string) {
    const trimmed = text.slice(0, RESUME_INPUT_MAX_CHARS)
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText: trimmed }),
      })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'apps.createError'))
      }
      setResumeText(trimmed)
      setMode('ready')
      onResumeSaved(trimmed)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('apps.createError'))
    } finally {
      setSaving(false)
    }
  }

  async function handlePdfUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.type !== 'application/pdf') {
      setError(t('resume.errorNonPdf'))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(t('resume.errorTooLarge'))
      return
    }
    setPdfLoading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch('/api/resume/parse-pdf', { method: 'POST', body: formData })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'resume.errorParseFailed'))
      }
      const payload = await response.json()
      const extracted = String(payload.text || '').trim()
      if (!extracted) {
        throw new Error(t('resume.errorParseFailed'))
      }
      await persistResume(extracted)
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : t('resume.errorParseFailed'))
    } finally {
      setPdfLoading(false)
    }
  }

  if (mode === 'ready' && resumeText.trim()) {
    return (
      <ResumeTailorPanel
        applicationId={applicationId}
        initialResumeText={resumeText}
        jobTitle={jobTitle}
        company={company}
        defaultLanguage={language}
        onResumeSaved={onResumeSaved}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{t('apps.stepResume')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('apps.resumePathDesc')}</p>
      </div>

      {mode === 'choose' && (
        <div className="grid gap-3">
          {savedResume ? (
            <Button type="button" className="h-auto justify-start p-4 text-left" onClick={() => persistResume(savedResume)} disabled={saving}>
              {t('apps.useSavedResume')}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{t('apps.noSavedResume')}</p>
          )}
          <Button type="button" variant="outline" className="h-auto justify-start p-4 text-left" onClick={() => setMode('have')}>
            {t('apps.haveResume')}
          </Button>
          <Button type="button" variant="outline" className="h-auto justify-start p-4 text-left" onClick={() => setMode('build')}>
            {t('apps.buildResume')}
          </Button>
        </div>
      )}

      {mode === 'build' && (
        <ResumeBuilderWizard
          onComplete={(generated) => {
            void persistResume(generated)
          }}
          onUseExisting={() => setMode('have')}
        />
      )}

      {mode === 'have' && (
        <div className="space-y-3">
          <Label htmlFor="job-resume-text">{t('apps.resumeTextLabel')}</Label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={pdfLoading}>
              <Upload className="h-4 w-4" />
              {pdfLoading ? t('resume.parsingPdf') : t('resume.uploadPdf')}
            </Button>
            <input ref={fileInputRef} type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />
          </div>
          {pdfLoading && <LoadingBar active estimatedTime={4} label={t('resume.parsingLabel')} />}
          <textarea
            id="job-resume-text"
            className="min-h-[220px] w-full resize-y rounded-[var(--radius-input)] border bg-background p-3 text-sm"
            value={resumeText}
            onChange={(event) => setResumeText(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))}
          />
          <Button type="button" className="w-full" disabled={saving || !resumeText.trim()} onClick={() => persistResume(resumeText)}>
            {saving ? t('apps.savingLanguage') : t('apps.resumeSaved')}
          </Button>
        </div>
      )}

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {t('interview.error')}: {error}
        </p>
      )}
    </div>
  )
}
