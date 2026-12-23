'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { LoadingBar } from '@/components/ui/loading-bar'
import { resolveApiError } from '@/lib/api/resolve-api-error'
import { downloadResumeDocx, downloadResumePdf } from '@/lib/resume-download'
import type { ResumeCheckerResult } from '@/lib/resume/checker-schema'
import type { ResumeReviewResult } from '@/lib/resume/review-schema'
import type { ResumeVisualMetrics } from '@/lib/resume/visual-metrics'
import {
  isCanvaImportEnabled,
  isCanvaWritebackEnabled,
  isDocsWritebackEnabled,
} from '@/lib/resume/phase2'
import { RESUME_INPUT_MAX_CHARS, type ResumeOutputLanguage } from '@/lib/validations'
import { LANG_CYCLE, LANG_LABELS, useLanguage } from '@/lib/i18n/context'

interface ResumeTailorPanelProps {
  applicationId: string
  initialResumeText: string
  jobTitle: string
  company: string
  defaultLanguage?: ResumeOutputLanguage
  onResumeSaved?: (resumeText: string) => void
}

type ReviewPayload = ResumeReviewResult & { metrics?: ResumeVisualMetrics }

export function ResumeTailorPanel({
  applicationId,
  initialResumeText,
  jobTitle,
  company,
  defaultLanguage,
  onResumeSaved,
}: ResumeTailorPanelProps) {
  const { t, lang } = useLanguage()
  const [resumeText, setResumeText] = useState(initialResumeText)
  const [resumeLanguage, setResumeLanguage] = useState<ResumeOutputLanguage>(defaultLanguage || lang)
  const [loading, setLoading] = useState(false)
  const [rewriteLoading, setRewriteLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [review, setReview] = useState<ReviewPayload | null>(null)
  const [result, setResult] = useState<ResumeCheckerResult | null>(null)
  const [wantsRewrite, setWantsRewrite] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [copied, setCopied] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfFileName, setPdfFileName] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [docsUrl, setDocsUrl] = useState('')
  const [docsLoading, setDocsLoading] = useState(false)
  const [docsPdfUrl, setDocsPdfUrl] = useState<string | null>(null)
  const [canvaUrl, setCanvaUrl] = useState('')
  const [canvaLoading, setCanvaLoading] = useState(false)
  const [writebackBusy, setWritebackBusy] = useState(false)
  const canvaImportOn = isCanvaImportEnabled()
  const docsWritebackOn = isDocsWritebackEnabled()
  const canvaWritebackOn = isCanvaWritebackEnabled()
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (defaultLanguage) setResumeLanguage(defaultLanguage)
  }, [defaultLanguage])

  useEffect(() => {
    if (!resumeText.trim() || resumeText === initialResumeText) return
    const timer = window.setTimeout(() => {
      void fetch(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText }),
      }).then((response) => {
        if (response.ok) onResumeSaved?.(resumeText)
      })
    }, 700)
    return () => window.clearTimeout(timer)
  }, [applicationId, initialResumeText, onResumeSaved, resumeText])

  async function parsePdfFile(file: File) {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError(t('resume.errorNonPdf'))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(t('resume.errorTooLarge'))
      return
    }
    setPdfLoading(true)
    setError(null)
    setPdfFileName(file.name)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch('/api/resume/parse-pdf', { method: 'POST', body: formData })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'resume.errorParseFailed'))
      }
      const payload = await response.json()
      const text = String(payload.text || '').slice(0, RESUME_INPUT_MAX_CHARS)
      // Prefill for review — autosave debounce handles persist after the student edits/keeps it.
      setResumeText(text)
      setPageCount(typeof payload.pageCount === 'number' ? payload.pageCount : null)
      setReview(null)
      setResult(null)
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : t('resume.errorParseFailed'))
      setPdfFileName(null)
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

  async function importGoogleDoc() {
    if (!docsUrl.trim()) return
    setDocsLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/resume/import-google-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: docsUrl.trim() }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.GOOGLE_DOC_IMPORT_FAILED'))
      }
      const text = String(payload.text || '').slice(0, RESUME_INPUT_MAX_CHARS)
      setResumeText(text)
      setDocsPdfUrl(typeof payload.pdfExportUrl === 'string' ? payload.pdfExportUrl : null)
      setReview(null)
      setResult(null)
    } catch (importError: unknown) {
      setError(importError instanceof Error ? importError.message : t('apiError.GOOGLE_DOC_IMPORT_FAILED'))
      setDocsPdfUrl(null)
    } finally {
      setDocsLoading(false)
    }
  }

  async function importCanvaDesign() {
    if (!canvaUrl.trim() || !canvaImportOn) return
    setCanvaLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/resume/import-canva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: canvaUrl.trim() }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(String(payload.error || t('resume.writebackPending')))
      }
      const text = String(payload.text || '').slice(0, RESUME_INPUT_MAX_CHARS)
      setResumeText(text)
      setReview(null)
      setResult(null)
    } catch (importError: unknown) {
      setError(importError instanceof Error ? importError.message : t('resume.writebackPending'))
    } finally {
      setCanvaLoading(false)
    }
  }

  async function writeBack(kind: 'docs' | 'canva') {
    const url = kind === 'docs' ? docsUrl.trim() : canvaUrl.trim()
    const text = (result?.tailoredResume || resumeText).trim()
    if (!url || !text) return
    setWritebackBusy(true)
    setError(null)
    try {
      const response = await fetch(
        kind === 'docs' ? '/api/resume/writeback-docs' : '/api/resume/writeback-canva',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, text, confirm: true }),
        }
      )
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(String(payload.error || t('resume.writebackPending')))
      }
    } catch (writeError: unknown) {
      setError(writeError instanceof Error ? writeError.message : t('resume.writebackPending'))
    } finally {
      setWritebackBusy(false)
    }
  }

  async function handleReview(event?: React.FormEvent) {
    event?.preventDefault()
    setLoading(true)
    setError(null)
    setResult(null)
    setWantsRewrite(false)
    setAcknowledged(false)
    try {
      const response = await fetch('/api/resume/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText,
          resumeLanguage,
          applicationId,
          pageCount: pageCount ?? undefined,
        }),
      })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'apiError.REVIEW_FAILED'))
      }
      setReview(await response.json())
    } catch (reviewError: unknown) {
      setError(reviewError instanceof Error ? reviewError.message : t('apiError.REVIEW_FAILED'))
    } finally {
      setLoading(false)
    }
  }

  async function handleRewrite() {
    if (!acknowledged) return
    setRewriteLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/resume/tailor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText,
          resumeLanguage,
          applicationId,
          consentToAiRewrite: true,
          acknowledgeAiMistakes: true,
          pageCount: pageCount ?? undefined,
        }),
      })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'apiError.TAILOR_FAILED'))
      }
      setResult(await response.json())
    } catch (rewriteError: unknown) {
      setError(rewriteError instanceof Error ? rewriteError.message : t('apiError.TAILOR_FAILED'))
    } finally {
      setRewriteLoading(false)
    }
  }

  async function handleCopy() {
    if (!result) return
    await navigator.clipboard.writeText(result.tailoredResume)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleDownloadPdf() {
    if (!result) return
    downloadResumePdf(result.tailoredResume, 'tailored-resume.pdf')
  }

  function handleDownloadSavedPdf() {
    if (!resumeText.trim()) return
    downloadResumePdf(resumeText, 'resume.pdf')
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle>{t('apps.resumeTab')}</CardTitle>
          <CardDescription>{t('apps.resumeTabDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleReview} className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="resume-text">{t('apps.optionalResume')}</Label>
                {resumeText.trim() && (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={handleDownloadSavedPdf}>
                    <Download className="h-3.5 w-3.5" />
                    {t('resume.downloadSaved')}
                  </Button>
                )}
              </div>
              <div
                role="button"
                tabIndex={0}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-input)] border border-dashed px-4 py-6 text-center transition-colors ${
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
                <Upload className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-medium">
                  {pdfLoading ? t('resume.parsingPdf') : t('resume.dropHint')}
                </p>
                {pdfFileName && !pdfLoading && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <FileText className="h-3 w-3" />
                    {pdfFileName}
                    <button
                      type="button"
                      className="inline-flex min-h-8 min-w-8 items-center justify-center"
                      aria-label={t('resume.removePdf')}
                      onClick={(event) => {
                        event.stopPropagation()
                        setPdfFileName(null)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handlePdfUpload} />
              {pdfLoading && <LoadingBar active estimatedTime={4} label={t('resume.parsingLabel')} />}
              <div className="space-y-2">
                <Label htmlFor="tailor-google-docs-url">{t('resume.googleDocsLabel')}</Label>
                <p className="text-xs text-muted-foreground">{t('resume.googleDocsHint')}</p>
                <input
                  id="tailor-google-docs-url"
                  type="url"
                  className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
                  placeholder={t('resume.googleDocsPlaceholder')}
                  value={docsUrl}
                  onChange={(event) => setDocsUrl(event.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={docsLoading || !docsUrl.trim()} onClick={() => void importGoogleDoc()}>
                    {docsLoading ? t('resume.googleDocsImporting') : t('resume.googleDocsImport')}
                  </Button>
                  {docsPdfUrl && (
                    <Button type="button" variant="outline" asChild>
                      <a href={docsPdfUrl} target="_blank" rel="noreferrer">
                        {t('resume.googleDocsPdf')}
                      </a>
                    </Button>
                  )}
                </div>
              </div>
              {docsLoading && <LoadingBar active estimatedTime={4} label={t('resume.googleDocsImporting')} />}
              {canvaImportOn ? (
                <div className="space-y-2">
                  <Label htmlFor="tailor-canva-url">{t('resume.canvaLabel')}</Label>
                  <p className="text-xs text-muted-foreground">{t('resume.canvaHint')}</p>
                  <input
                    id="tailor-canva-url"
                    type="url"
                    className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
                    placeholder={t('resume.canvaPlaceholder')}
                    value={canvaUrl}
                    onChange={(event) => setCanvaUrl(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={canvaLoading || !canvaUrl.trim()}
                    onClick={() => void importCanvaDesign()}
                  >
                    {canvaLoading ? t('resume.canvaImporting') : t('resume.canvaImport')}
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t('resume.canvaHint')}</p>
              )}
              <textarea
                id="resume-text"
                className="min-h-40 w-full rounded-[var(--radius-input)] border bg-background p-3 text-sm"
                placeholder={t('resume.resumePlaceholder')}
                value={resumeText}
                onChange={(event) => setResumeText(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="resumeLanguage">{t('apps.aiLanguageLabel')}</Label>
              <select
                id="resumeLanguage"
                className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
                value={resumeLanguage}
                onChange={(e) => setResumeLanguage(e.target.value as ResumeOutputLanguage)}
              >
                {LANG_CYCLE.map((code) => (
                  <option key={code} value={code}>{LANG_LABELS[code]}</option>
                ))}
              </select>
            </div>

            {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{t('interview.error')}: {error}</div>}

            <Button type="submit" className="w-full font-bold" disabled={loading || !resumeText}>
              {loading ? t('resume.reviewing') : t('resume.reviewSubmit')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {(loading || rewriteLoading) && (
          <Card className="border-0 shadow-sm">
            <CardContent className="pt-6">
              <LoadingBar active estimatedTime={20} label={rewriteLoading ? t('resume.tailoringLabel') : t('resume.reviewing')} />
            </CardContent>
          </Card>
        )}

        {review && !loading && (
          <>
            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle>{t('resume.reviewTitle')}</CardTitle>
                <CardDescription>{review.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {review.metrics && (
                  <p>
                    {review.metrics.pageCount && review.metrics.pageCount > 1
                      ? t('resume.lengthPages').replace('{count}', String(review.metrics.pageCount))
                      : review.metrics.tooLong
                        ? t('resume.lengthWords').replace('{count}', String(review.metrics.wordCount))
                        : t('resume.lengthOnePage')}
                    {' '}({review.metrics.wordCount} {t('resume.words')})
                  </p>
                )}
                <NoteList title={t('resume.lookTitle')} items={review.lookNotes} />
                <NoteList title={t('resume.lengthTitle')} items={review.lengthNotes} />
                <NoteList title={t('resume.wordingTitle')} items={review.wordingNotes} />
                <NoteList title={t('resume.missingTitle')} items={review.missingFromJob} />
                <ol className="space-y-3">
                  {review.priorityFixes.map((fix, index) => (
                    <li key={`${fix.priority}-${fix.title}`} className="rounded-lg border p-3">
                      <p className="font-semibold">{index + 1}. {fix.title}</p>
                      <p className="text-muted-foreground">{fix.detail}</p>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle>{t('resume.nextTitle')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button type="button" className="w-full" onClick={() => { setReview(null); setResult(null) }}>
                  {t('resume.resubmit')}
                </Button>
                <Button type="button" variant="outline" className="w-full" onClick={() => setWantsRewrite(true)}>
                  {t('resume.wantAiImprove')}
                </Button>
                {wantsRewrite && (
                  <div className="space-y-3 rounded-lg border p-3">
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={acknowledged}
                        onChange={(event) => setAcknowledged(event.target.checked)}
                      />
                      <span>{t('resume.admitMistakes')}</span>
                    </label>
                    <Button type="button" className="w-full" disabled={!acknowledged || rewriteLoading} onClick={handleRewrite}>
                      {t('resume.improveNow')}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {result && !rewriteLoading && (
          <Card className="border-0 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t('resume.tailoredTitle')}</CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleDownloadPdf} className="gap-1.5">
                  <Download className="h-3.5 w-3.5" />{t('resume.pdfButton')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => downloadResumeDocx(result.tailoredResume, 'tailored-resume.docx')}
                >
                  <Download className="h-3.5 w-3.5" />{t('resume.downloadDocx')}
                </Button>
                <Button variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? t('resume.copiedButton') : t('resume.copyButton')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Progress value={result.atsScore} className="flex-1" />
                <span className="text-2xl font-black">{result.atsScore}%</span>
              </div>
              <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">
                {result.tailoredResume}
              </pre>
              {(docsWritebackOn || canvaWritebackOn) && (
                <div className="flex flex-wrap gap-2">
                  {docsWritebackOn ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={writebackBusy || !docsUrl.trim()}
                      onClick={() => void writeBack('docs')}
                    >
                      {t('resume.writebackDocs')}
                    </Button>
                  ) : null}
                  {canvaWritebackOn ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={writebackBusy || !canvaUrl.trim()}
                      onClick={() => void writeBack('canva')}
                    >
                      {t('resume.writebackCanva')}
                    </Button>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!review && !result && !loading && (
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle>{t('resume.before.title')}</CardTitle>
              <CardDescription>{t('apps.resumeEmpty')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <ul className="space-y-2 text-muted-foreground">
                <li>{t('resume.before.bullet1')}</li>
                <li>{t('resume.before.bullet2')}</li>
                <li>{t('resume.before.bullet3')}</li>
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

function NoteList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-1 list-disc ps-5 text-muted-foreground">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  )
}
