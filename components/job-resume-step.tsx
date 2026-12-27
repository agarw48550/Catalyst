'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { LoadingBar } from '@/components/ui/loading-bar'
import { ResumeBuilderWizard } from '@/components/resume-builder-wizard'
import { ResumeTailorPanel } from '@/components/resume-tailor-panel'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { downloadResumeDocx, downloadResumePdf } from '@/lib/resume-download'
import type { ResumeBuilderData } from '@/lib/resume/builder-schema'
import { guessResumeName, resumeDocxFilename, resumePdfFilename } from '@/lib/resume/pdf-filename'
import { RESUME_INPUT_MAX_CHARS, type ResumeOutputLanguage } from '@/lib/validations'
import { useLanguage } from '@/lib/i18n/context'
import { pollMineruResumeJob, resumeParseStageLabel, useResumePdfParse } from '@/hooks/use-resume-pdf-parse'

const MAX_PDF_BYTES = 5 * 1024 * 1024

export function JobResumeStep({
  applicationId,
  initialResumeText,
  jobTitle,
  company,
  language,
  onResumeSaved,
  resumeOnly = false,
}: {
  applicationId: string
  initialResumeText: string
  jobTitle: string
  company: string
  language: ResumeOutputLanguage
  onResumeSaved: (resumeText: string) => void
  /** When true, skip embedding the review/tailor panel (parent shows it in another tab). */
  resumeOnly?: boolean
}) {
  const { t, lang } = useLanguage()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lastFileRef = useRef<File | null>(null)
  const resumeTextRef = useRef<HTMLTextAreaElement>(null)
  const { pdfLoading, setPdfLoading, parseStage, slow } = useResumePdfParse()
  const [resumeText, setResumeText] = useState(initialResumeText)
  const [savedResume, setSavedResume] = useState<string | null>(null)
  const [builderSeed, setBuilderSeed] = useState<ResumeBuilderData | undefined>(undefined)
  const [pendingSaveText, setPendingSaveText] = useState<string | null>(null)
  const [mode, setMode] = useState<'choose' | 'have' | 'build' | 'ready'>(
    initialResumeText.trim() ? 'ready' : 'choose',
  )
  const [pdfFileName, setPdfFileName] = useState<string | null>(null)
  const [mineruStatus, setMineruStatus] = useState<'idle' | 'improving' | 'upgraded'>('idle')
  const [scanFailed, setScanFailed] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const hasUnsavedDraft = resumeText.trim() !== initialResumeText.trim() && mode === 'have'

  useEffect(() => {
    if (!initialResumeText.trim()) return
    setResumeText(initialResumeText)
    setMode('ready')
  }, [initialResumeText])

  useEffect(() => {
    void fetch('/api/jobs/resume')
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json()
        if (typeof payload.resumeText === 'string' && payload.resumeText.trim()) {
          setSavedResume(payload.resumeText)
        }
      })
      .catch(() => undefined)
  }, [])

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
      setSavedResume(trimmed)
      setMode('ready')
      setPendingSaveText(null)
      onResumeSaved(trimmed)
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : t('apps.createError'))
    } finally {
      setSaving(false)
    }
  }

  function requestPersist(text: string) {
    const trimmed = text.trim()
    if (!trimmed) return
    const replacing = Boolean(initialResumeText.trim() || savedResume?.trim())
    if (replacing && trimmed !== (initialResumeText.trim() || savedResume?.trim())) {
      setPendingSaveText(trimmed)
      return
    }
    void persistResume(trimmed)
  }

  async function parsePdfFile(file: File) {
    const lower = file.name.toLowerCase()
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf')
    const isDocx =
      lower.endsWith('.docx') ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    if (!isPdf && !isDocx) {
      setError(t('resume.errorNonPdf'))
      return
    }
    if (file.size > MAX_PDF_BYTES) {
      setError(t('resume.errorTooLarge'))
      return
    }
    lastFileRef.current = file
    setPdfLoading(true)
    setError(null)
    setScanFailed(false)
    setPdfFileName(file.name)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('language', lang)
      const response = await fetch('/api/resume/parse-pdf', { method: 'POST', body: formData })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'resume.errorParseFailed'))
      }
      const payload = await response.json()
      const extracted = String(payload.text || '').trim().slice(0, RESUME_INPUT_MAX_CHARS)
      const jobId = typeof payload.mineruJobId === 'string' ? payload.mineruJobId : ''
      if (!extracted && !jobId) {
        throw new Error(t('resume.errorParseFailed'))
      }
      if (extracted) {
        setResumeText(extracted)
        if (payload.structured && typeof payload.structured === 'object') {
          setBuilderSeed(payload.structured as ResumeBuilderData)
        }
        setMode('have')
        setPdfLoading(false)
      }
      if (jobId) {
        setMineruStatus('improving')
        const upgraded = await pollMineruResumeJob(jobId)
        if (upgraded?.upgraded && upgraded.text.trim()) {
          const next = upgraded.text.trim().slice(0, RESUME_INPUT_MAX_CHARS)
          setResumeText((current) => (!current.trim() || current.trim() === extracted ? next : current))
          if (upgraded.structured) setBuilderSeed(upgraded.structured)
          setMode('have')
          setMineruStatus('upgraded')
        } else if (!extracted) {
          setMode('have')
          setScanFailed(true)
          setError(upgraded?.error || t('resume.scanParseFailed'))
          setMineruStatus('idle')
        } else {
          setMineruStatus('idle')
        }
      }
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : t('resume.errorParseFailed'))
      setPdfFileName(null)
      setMineruStatus('idle')
    } finally {
      setPdfLoading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function handlePdfUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) void parsePdfFile(file)
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void parsePdfFile(file)
  }

  async function downloadSavedPdf(text: string) {
    try {
      await downloadResumePdf(text, resumePdfFilename({ name: guessResumeName(text) }))
    } catch {
      setError('Could not download the PDF. Try again.')
    }
  }

  if (mode === 'ready' && resumeText.trim()) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-input)] border bg-muted/40 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t('apps.savedResumeTitle')}</p>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground whitespace-pre-wrap">
              {resumeText.slice(0, 240)}
              {resumeText.length > 240 ? '…' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void downloadSavedPdf(resumeText)}
            >
              <Download className="h-3.5 w-3.5" />
              {t('resume.downloadSaved')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                downloadResumeDocx(
                  resumeText,
                  resumeDocxFilename({ name: guessResumeName(resumeText) }),
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              {t('resume.downloadDocx')}
            </Button>
          </div>
        </div>
        {!resumeOnly && (
          <ResumeTailorPanel
            applicationId={applicationId}
            initialResumeText={resumeText}
            jobTitle={jobTitle}
            company={company}
            defaultLanguage={language}
            onResumeSaved={onResumeSaved}
          />
        )}
        {resumeOnly && (
          <Button type="button" variant="outline" onClick={() => setMode('have')}>
            {t('apps.haveResume')}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t('apps.resumePathDesc')}</p>

      {mode === 'choose' && (
        <div className="grid gap-3">
          {savedResume ? (
            <div className="space-y-2 rounded-[var(--radius-input)] border p-4">
              <p className="text-sm font-medium">{t('apps.savedResumeTitle')}</p>
              <p className="line-clamp-3 text-xs text-muted-foreground whitespace-pre-wrap">
                {savedResume.slice(0, 280)}
                {savedResume.length > 280 ? '…' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => requestPersist(savedResume)} disabled={saving}>
                  {t('apps.useSavedResume')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => void downloadSavedPdf(savedResume)}
                >
                  <Download className="h-4 w-4" />
                  {t('resume.downloadSaved')}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('apps.noSavedResume')}</p>
          )}
          <Button type="button" variant="outline" className="h-auto justify-start p-4 text-left" onClick={() => setMode('have')}>
            {t('apps.haveResume')}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-auto justify-start p-4 text-left"
            onClick={() => {
              setBuilderSeed(undefined)
              setMode('build')
            }}
          >
            {t('apps.buildResume')}
          </Button>
        </div>
      )}

      {mode === 'build' && (
        <ResumeBuilderWizard
          initialStructured={builderSeed}
          onComplete={(generated) => {
            requestPersist(generated)
          }}
          onUseExisting={() => setMode('have')}
        />
      )}

      {mode === 'have' && (
        <div className="space-y-3">
          {pendingSaveText !== null && (
            <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3" role="region">
              <p className="text-sm font-semibold">{t('resume.confirmImportTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('resume.confirmImportLead')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={() => void persistResume(pendingSaveText)}
                >
                  {t('resume.confirmImportUse')}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setPendingSaveText(null)}>
                  {t('resume.confirmImportDiscard')}
                </Button>
              </div>
            </div>
          )}

          <Label htmlFor="job-resume-text">
            {hasUnsavedDraft ? t('resume.extractedPreview') : t('apps.resumePreviewTitle')}
          </Label>
          <p className="text-sm text-muted-foreground">{t('apps.resumePreviewDesc')}</p>
          {builderSeed && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMode('build')
              }}
            >
              {t('dash.openBuilder')}
            </Button>
          )}
          <div
            role="button"
            tabIndex={0}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-input)] border border-dashed px-4 py-8 text-center transition-colors ${
              dragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/30 bg-muted/20'
            }`}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            onDragEnter={(event) => {
              event.preventDefault()
              setDragOver(true)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={(event) => {
              event.preventDefault()
              setDragOver(false)
            }}
            onDrop={handleDrop}
          >
            <Upload className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm font-medium">
              {pdfLoading ? resumeParseStageLabel(parseStage, t) : t('resume.dropHint')}
            </p>
            {pdfFileName && (
              <p className="text-xs text-muted-foreground">{pdfFileName}</p>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={handlePdfUpload}
          />
          {pdfLoading && (
            <div className="space-y-2" aria-live="polite" aria-busy="true">
              <LoadingBar
                active
                estimatedTime={12}
                label={slow ? t('resume.parsingSlow') : resumeParseStageLabel(parseStage, t)}
              />
            </div>
          )}
          {mineruStatus === 'improving' && (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {t('resume.mineruImproving')}
            </p>
          )}
          {mineruStatus === 'upgraded' && (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {t('resume.mineruUpgraded')}
            </p>
          )}
          <textarea
            id="job-resume-text"
            ref={resumeTextRef}
            className="min-h-[220px] w-full resize-y rounded-[var(--radius-input)] border bg-background p-3 text-sm"
            placeholder={t('resume.resumePlaceholder')}
            value={resumeText}
            onChange={(event) => setResumeText(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))}
          />
          <Button
            type="button"
            className="w-full"
            disabled={saving || !resumeText.trim()}
            onClick={() => requestPersist(resumeText)}
          >
            {saving ? t('apps.savingLanguage') : t('apps.resumeSaved')}
          </Button>
        </div>
      )}

      {error && (
        <div className="space-y-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          <p>
            {t('interview.error')}: {error}
          </p>
          {scanFailed && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const retryFile = lastFileRef.current
                  if (retryFile) void parsePdfFile(retryFile)
                }}
              >
                {t('resume.scanRetry')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMode('have')
                  resumeTextRef.current?.focus()
                }}
              >
                {t('resume.scanPasteInstead')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}