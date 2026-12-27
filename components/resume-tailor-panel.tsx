'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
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
import {
  fetchWithTimeout,
  ResumeRequestTimeoutError,
  REVIEW_TIMEOUT_MS,
  TAILOR_POLL_INTERVAL_MS,
  TAILOR_POLL_TIMEOUT_MS,
  TAILOR_TIMEOUT_MS,
} from '@/lib/resume/fetch-timeout'
import { guessResumeName, resumeDocxFilename, resumePdfFilename } from '@/lib/resume/pdf-filename'
import { pollMineruResumeJob, resumeParseStageLabel, useResumePdfParse } from '@/hooks/use-resume-pdf-parse'
import {
  applyTailorChanges,
  changesFromResumeDiff,
  type TailorChange,
} from '@/lib/resume/tailor-changes'
import { looksLikeResume } from '@/lib/resume/looks-like-resume'
import {
  clearResumeDraft,
  clearTailorSession,
  listResumeVersions,
  loadResumeDraft,
  loadResumeReview,
  loadTailorJobId,
  loadTailorSession,
  persistResumeDraft,
  persistResumeReview,
  persistTailorJobId,
  persistTailorSession,
  pushResumeVersion,
  type ResumeVersion,
} from '@/lib/resume/versions'

export interface ResumeTailorPanelProps {
  applicationId: string
  initialResumeText: string
  jobTitle: string
  company: string
  defaultLanguage?: ResumeOutputLanguage
  /** Hide the panel language picker when the parent already shows one. */
  hideLanguagePicker?: boolean
  onResumeSaved?: (resumeText: string) => void
}

type ReviewPayload = ResumeReviewResult & { metrics?: ResumeVisualMetrics }
type TailorRetryAction = 'review' | 'tailor' | null

export function ResumeTailorPanel({
  applicationId,
  initialResumeText,
  jobTitle,
  company,
  defaultLanguage,
  hideLanguagePicker = false,
  onResumeSaved,
}: ResumeTailorPanelProps) {
  const { t, lang } = useLanguage()
  const scope = applicationId

  const [savedResumeText, setSavedResumeText] = useState(initialResumeText)
  const [draftText, setDraftText] = useState(initialResumeText)
  const [pendingImport, setPendingImport] = useState<string | null>(null)
  const [resumeLanguage, setResumeLanguage] = useState<ResumeOutputLanguage>(defaultLanguage || lang)
  const [loading, setLoading] = useState(false)
  const [rewriteLoading, setRewriteLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [timeoutMessage, setTimeoutMessage] = useState(false)
  const [retryAction, setRetryAction] = useState<TailorRetryAction>(null)
  const [review, setReview] = useState<ReviewPayload | null>(null)
  const [result, setResult] = useState<ResumeCheckerResult | null>(null)
  /** True when a later tailor failed; previous result stays but is labeled/dimmed. */
  const [staleTailorResult, setStaleTailorResult] = useState(false)
  const [tailorChanges, setTailorChanges] = useState<TailorChange[]>([])
  const [tailoredDraft, setTailoredDraft] = useState('')
  const [wantsRewrite, setWantsRewrite] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [copied, setCopied] = useState(false)
  const [progressStage, setProgressStage] = useState<string | null>(null)
  const [progressStep, setProgressStep] = useState(0)
  const [activeModelHint, setActiveModelHint] = useState<string | null>(null)
  const progressTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  const { pdfLoading, setPdfLoading, parseStage, slow } = useResumePdfParse()
  const [savedPdfLoading, setSavedPdfLoading] = useState(false)
  const [pdfFileName, setPdfFileName] = useState<string | null>(null)
  const [mineruStatus, setMineruStatus] = useState<'idle' | 'improving' | 'upgraded'>('idle')
  const [scanFailed, setScanFailed] = useState(false)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [docsUrl, setDocsUrl] = useState('')
  const [canvaUrl, setCanvaUrl] = useState('')
  const [canvaLoading, setCanvaLoading] = useState(false)
  const [writebackBusy, setWritebackBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savingTailored, setSavingTailored] = useState(false)
  const [versions, setVersions] = useState<ResumeVersion[]>([])
  const canvaImportOn = isCanvaImportEnabled()
  const docsWritebackOn = isDocsWritebackEnabled()
  const canvaWritebackOn = isCanvaWritebackEnabled()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lastFileRef = useRef<File | null>(null)
  const resumeTextRef = useRef<HTMLTextAreaElement>(null)

  const workingText = pendingImport ?? draftText
  const hasUnsavedDraft = workingText.trim() !== savedResumeText.trim()
  const showExtractedLabel = pendingImport !== null || hasUnsavedDraft

  useEffect(() => {
    if (defaultLanguage) setResumeLanguage(defaultLanguage)
  }, [defaultLanguage])

  useEffect(() => {
    setSavedResumeText(initialResumeText)
    const stored = loadResumeDraft(scope)
    if (stored != null && stored !== initialResumeText) {
      setDraftText(stored)
    } else {
      setDraftText(initialResumeText)
    }
    setVersions(listResumeVersions(scope))
    const storedReview = loadResumeReview<ReviewPayload>(scope)
    if (storedReview) setReview(storedReview)
    const storedTailor = loadTailorSession<{
      sourceResumeText: string
      result: ResumeCheckerResult
      changes: TailorChange[]
      tailoredDraft: string
      jobId?: string | null
    }>(scope)
    if (storedTailor?.result && storedTailor.tailoredDraft) {
      setResult(storedTailor.result)
      setTailorChanges(Array.isArray(storedTailor.changes) ? storedTailor.changes : [])
      setTailoredDraft(storedTailor.tailoredDraft)
      setWantsRewrite(true)
      setAcknowledged(true)
      return
    }

    // Fresh browser / cleared localStorage: restore latest completed job from the server.
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch(
          `/api/resume/tailor/latest?applicationId=${encodeURIComponent(applicationId)}`,
          { method: 'GET', headers: { Accept: 'application/json' } },
        )
        if (cancelled || response.status === 204 || !response.ok) return
        const payload = await response.json()
        if (cancelled || !payload?.result) return
        const sourceText =
          typeof payload.sourceResumeText === 'string' && payload.sourceResumeText.trim()
            ? payload.sourceResumeText
            : stored || initialResumeText
        const resultPayload = payload.result as ResumeCheckerResult
        const changes = changesFromResumeDiff(
          sourceText,
          resultPayload.tailoredResume,
          resultPayload.bulletRewrites || [],
        )
        // Draft starts from the original so a damaged tailoredResume never reaches PDF/DOCX/save.
        setResult(resultPayload)
        setTailorChanges(changes)
        setTailoredDraft(sourceText)
        setWantsRewrite(true)
        setAcknowledged(true)
        persistTailorSession(scope, {
          jobId: payload.jobId || null,
          sourceResumeText: sourceText,
          result: resultPayload,
          changes,
          tailoredDraft: sourceText,
          savedAt: new Date().toISOString(),
        })
      } catch {
        // Offline / table missing — keep local-only state
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applicationId, initialResumeText, scope])

  useEffect(() => {
    if (pendingImport !== null) return
    persistResumeDraft(scope, draftText)
  }, [draftText, pendingImport, scope])

  const persistSaved = useCallback(
    async (text: string, versionLabel: string) => {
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
        setSavedResumeText(trimmed)
        setDraftText(trimmed)
        clearResumeDraft(scope)
        setPendingImport(null)
        setVersions(pushResumeVersion(scope, trimmed, versionLabel))
        onResumeSaved?.(trimmed)
      } catch (saveError: unknown) {
        setError(saveError instanceof Error ? saveError.message : t('apps.createError'))
      } finally {
        setSaving(false)
      }
    },
    [applicationId, onResumeSaved, scope, t],
  )

  function confirmImport() {
    if (!pendingImport) return
    const next = pendingImport.slice(0, RESUME_INPUT_MAX_CHARS)
    setDraftText(next)
    setPendingImport(null)
    setReview(null)
    setResult(null)
    void persistSaved(next, 'Imported resume')
  }

  function discardImport() {
    setPendingImport(null)
    setReview(null)
    setResult(null)
  }

  function queueImport(text: string) {
    const clipped = text.slice(0, RESUME_INPUT_MAX_CHARS)
    setPendingImport(clipped)
    setReview(null)
    setResult(null)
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
    if (file.size > 5 * 1024 * 1024) {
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
      const text = String(payload.text || '').slice(0, RESUME_INPUT_MAX_CHARS)
      const jobId = typeof payload.mineruJobId === 'string' ? payload.mineruJobId : ''
      setPageCount(typeof payload.pageCount === 'number' ? payload.pageCount : null)
      if (!text.trim() && !jobId) {
        throw new Error(t('resume.errorParseFailed'))
      }
      if (text.trim()) {
        queueImport(text)
        setPdfLoading(false)
      }
      if (jobId) {
        setMineruStatus('improving')
        const upgraded = await pollMineruResumeJob(jobId)
        if (upgraded?.upgraded && upgraded.text.trim()) {
          const next = upgraded.text.trim().slice(0, RESUME_INPUT_MAX_CHARS)
          setPendingImport((current) => (current === null || current === text ? next : current))
          setMineruStatus('upgraded')
        } else if (!text.trim()) {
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
      queueImport(text)
    } catch (importError: unknown) {
      setError(importError instanceof Error ? importError.message : t('resume.writebackPending'))
    } finally {
      setCanvaLoading(false)
    }
  }

  async function writeBack(kind: 'docs' | 'canva') {
    const url = kind === 'docs' ? docsUrl.trim() : canvaUrl.trim()
    // Prefer the on-screen draft (starts from the original + accepted cards).
    // Never fall back to a possibly truncated server tailoredResume for export/writeback.
    const text = (tailoredDraft || workingText).trim()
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
        },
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

  function clearProgressTimers() {
    for (const timer of progressTimers.current) clearTimeout(timer)
    progressTimers.current = []
  }

  function startProgressSequence(mode: 'review' | 'tailor') {
    clearProgressTimers()
    setActiveModelHint(null)
    const stages =
      mode === 'review'
        ? [
            { at: 0, step: 1, label: 'Reading your resume…' },
            { at: 8_000, step: 2, label: 'Matching to the job…' },
            { at: 30_000, step: 2, label: 'Still matching — trying another model if needed…' },
            { at: 55_000, step: 3, label: 'Writing review notes…' },
          ]
        : [
            { at: 0, step: 1, label: 'Reading your resume…' },
            { at: 8_000, step: 2, label: 'Matching to the job…' },
            { at: 35_000, step: 2, label: 'Still matching — this can take a couple of minutes…' },
            { at: 90_000, step: 3, label: 'Writing the tailored draft in the background…' },
            { at: 150_000, step: 3, label: 'Almost done — checking facts from your resume…' },
          ]
    for (const stage of stages) {
      const timer = setTimeout(() => {
        // Skip late "almost done" style stages if the request already finished/failed.
        setProgressStep(stage.step)
        setProgressStage(stage.label)
      }, stage.at)
      progressTimers.current.push(timer)
    }
  }

  async function handleReview(event?: React.FormEvent) {
    event?.preventDefault()
    const textForReview = pendingImport ?? draftText
    if (!textForReview.trim()) return
    if (textForReview.length > RESUME_INPUT_MAX_CHARS) {
      setError('Resume text must be 20,000 characters or fewer.')
      return
    }
    if (!looksLikeResume(textForReview)) {
      setError('That text does not look like a resume. Paste your resume and try again.')
      return
    }
    setLoading(true)
    startProgressSequence('review')
    setError(null)
    setTimeoutMessage(false)
    setRetryAction(null)
    setResult(null)
    setWantsRewrite(false)
    setAcknowledged(false)
    try {
      const response = await fetchWithTimeout(
        '/api/resume/review',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resumeText: textForReview,
            resumeLanguage,
            applicationId,
            pageCount: pageCount ?? undefined,
          }),
        },
        REVIEW_TIMEOUT_MS,
      )
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(resolveApiError(payload, t, 'apiError.REVIEW_FAILED'))
      }
      const model = response.headers?.get?.('X-AI-Model')
      if (model) setActiveModelHint(model.replace(/^openrouter\//, ''))
      setProgressStep(3)
      setProgressStage('Writing review notes')
      const reviewPayload = (await response.json()) as ReviewPayload
      setReview(reviewPayload)
      persistResumeReview(scope, reviewPayload)
    } catch (reviewError: unknown) {
      clearProgressTimers()
      setProgressStage(null)
      setProgressStep(0)
      if (reviewError instanceof ResumeRequestTimeoutError) {
        setTimeoutMessage(true)
        setRetryAction('review')
        setError(t('resume.timeoutError'))
      } else {
        setError(reviewError instanceof Error ? reviewError.message : t('apiError.REVIEW_FAILED'))
      }
    } finally {
      clearProgressTimers()
      setLoading(false)
      setProgressStage(null)
      setProgressStep(0)
    }
  }

  function applyTailorPayload(textForTailor: string, payload: ResumeCheckerResult, jobId?: string | null) {
    const changes = changesFromResumeDiff(
      textForTailor,
      payload.tailoredResume,
      payload.bulletRewrites || [],
    )
    setResult(payload)
    setStaleTailorResult(false)
    setTailorChanges(changes)
    setTailoredDraft(textForTailor)
    persistTailorSession(scope, {
      jobId: jobId || null,
      sourceResumeText: textForTailor,
      result: payload,
      changes,
      tailoredDraft: textForTailor,
      savedAt: new Date().toISOString(),
    })
  }

  async function pollTailorJob(jobId: string, textForTailor: string): Promise<ResumeCheckerResult> {
    persistTailorJobId(scope, jobId)
    const started = Date.now()
    while (Date.now() - started < TAILOR_POLL_TIMEOUT_MS) {
      await new Promise((resolve) => setTimeout(resolve, TAILOR_POLL_INTERVAL_MS))
      const response = await fetchWithTimeout(
        `/api/resume/tailor/${jobId}`,
        { method: 'GET', headers: { Accept: 'application/json' } },
        20_000,
      )
      const payload = await response.json()
      if (response.status === 200 && payload.status === 'complete' && payload.result) {
        const model = typeof payload.model === 'string' ? payload.model : response.headers?.get?.('X-AI-Model')
        if (model) setActiveModelHint(String(model).replace(/^openrouter\//, ''))
        return payload.result as ResumeCheckerResult
      }
      if (payload.status === 'failed' || (!response.ok && response.status !== 404)) {
        throw new Error(resolveApiError(payload, t, 'apiError.TAILOR_FAILED'))
      }
      // pending / processing — keep waiting
    }
    throw new ResumeRequestTimeoutError()
  }

  async function handleRewrite() {
    if (!acknowledged) return
    const textForTailor = pendingImport ?? draftText
    if (!looksLikeResume(textForTailor)) {
      setError('That text does not look like a resume. Paste your resume and try again.')
      return
    }
    setRewriteLoading(true)
    startProgressSequence('tailor')
    setError(null)
    setTimeoutMessage(false)
    setRetryAction(null)
    setStaleTailorResult(false)
    try {
      const existingJobId = loadTailorJobId(scope)
      if (existingJobId && !result) {
        setProgressStage('Resuming your tailor job…')
        const resumed = await pollTailorJob(existingJobId, textForTailor)
        applyTailorPayload(textForTailor, resumed, existingJobId)
        return
      }

      const response = await fetchWithTimeout(
        '/api/resume/tailor',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resumeText: textForTailor,
            resumeLanguage,
            applicationId,
            consentToAiRewrite: true,
            acknowledgeAiMistakes: true,
            pageCount: pageCount ?? undefined,
          }),
        },
        TAILOR_TIMEOUT_MS,
      )
      const payload = await response.json()

      if (response.status === 202 && payload.jobId) {
        setProgressStep(2)
        setProgressStage('Tailoring in the background — you can keep this tab open…')
        const resultPayload = await pollTailorJob(String(payload.jobId), textForTailor)
        setProgressStep(3)
        setProgressStage('Checking that every fact is already in your resume')
        applyTailorPayload(textForTailor, resultPayload, String(payload.jobId))
        return
      }

      if (!response.ok) {
        throw new Error(resolveApiError(payload, t, 'apiError.TAILOR_FAILED'))
      }
      const model = response.headers?.get?.('X-AI-Model')
      if (model) setActiveModelHint(model.replace(/^openrouter\//, ''))
      setProgressStep(3)
      setProgressStage('Checking that every fact is already in your resume')
      applyTailorPayload(textForTailor, payload as ResumeCheckerResult)
    } catch (rewriteError: unknown) {
      clearProgressTimers()
      setProgressStage(null)
      setProgressStep(0)
      // Keep the last successful tailor visible, but mark it so it is not mistaken for this run.
      setStaleTailorResult(true)
      if (rewriteError instanceof ResumeRequestTimeoutError) {
        setTimeoutMessage(true)
        setRetryAction('tailor')
        setError(t('resume.timeoutError'))
      } else {
        setError(rewriteError instanceof Error ? rewriteError.message : t('apiError.TAILOR_FAILED'))
      }
    } finally {
      clearProgressTimers()
      setRewriteLoading(false)
      setProgressStage(null)
      setProgressStep(0)
    }
  }

  function updateChangeStatus(id: string, status: 'accepted' | 'rejected') {
    const original = pendingImport ?? draftText
    const nextChanges = tailorChanges.map((change) =>
      change.id === id ? { ...change, status } : change,
    )
    const nextDraft = applyTailorChanges(original, nextChanges)
    setTailorChanges(nextChanges)
    setTailoredDraft(nextDraft)
    if (result) {
      persistTailorSession(scope, {
        sourceResumeText: original,
        result,
        changes: nextChanges,
        tailoredDraft: nextDraft,
        savedAt: new Date().toISOString(),
      })
    }
  }

  async function saveTailoredToJob() {
    const text = tailoredDraft.trim()
    if (!text) return
    setSavingTailored(true)
    setError(null)
    try {
      await persistSaved(text, `Tailored for ${company}`)
      clearTailorSession(scope)
    } catch {
      /* persistSaved sets error */
    } finally {
      setSavingTailored(false)
    }
  }

  function restoreVersion(version: ResumeVersion) {
    setDraftText(version.text)
    setPendingImport(null)
    setReview(null)
    setResult(null)
  }

  async function handleCopy() {
    if (!tailoredDraft.trim()) return
    await navigator.clipboard.writeText(tailoredDraft)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  async function handleDownloadPdf() {
    if (!tailoredDraft.trim()) return
    setError(null)
    try {
      await downloadResumePdf(
        tailoredDraft,
        resumePdfFilename({
          name: guessResumeName(tailoredDraft),
          company,
        }),
      )
    } catch {
      setError('Could not download the PDF. Try again.')
    }
  }

  async function handleDownloadSavedPdf() {
    const text = savedResumeText.trim()
    if (!text) return
    setSavedPdfLoading(true)
    setError(null)
    try {
      await downloadResumePdf(
        text,
        resumePdfFilename({ name: guessResumeName(text) }),
      )
    } catch {
      setError('Could not download the PDF. Try again.')
    } finally {
      setSavedPdfLoading(false)
    }
  }

  function handleRetry() {
    if (retryAction === 'review') void handleReview()
    else if (retryAction === 'tailor') void handleRewrite()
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
            {pendingImport !== null && (
              <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3" role="region">
                <p className="text-sm font-semibold">{t('resume.confirmImportTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('resume.confirmImportLead')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={confirmImport} disabled={saving}>
                    {t('resume.confirmImportUse')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={discardImport}>
                    {t('resume.confirmImportDiscard')}
                  </Button>
                </div>
              </div>
            )}

            {versions.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">{t('resume.versionHistory')}</p>
                <ul className="max-h-32 space-y-1 overflow-y-auto text-xs">
                  {versions.map((version) => (
                    <li key={version.id} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                      <span className="truncate text-muted-foreground">
                        {version.label} · {new Date(version.savedAt).toLocaleString()}
                      </span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => restoreVersion(version)}>
                        {t('resume.restoreVersion')}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="resume-text">
                  {showExtractedLabel ? t('resume.extractedPreview') : t('apps.optionalResume')}
                </Label>
                {savedResumeText.trim() && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={savedPdfLoading}
                    onClick={() => void handleDownloadSavedPdf()}
                  >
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
                  {pdfLoading ? resumeParseStageLabel(parseStage, t) : t('resume.dropHint')}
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
              ) : null}
              <textarea
                id="resume-text"
                ref={resumeTextRef}
                className="min-h-40 w-full rounded-[var(--radius-input)] border bg-background p-3 text-sm"
                placeholder={t('resume.resumePlaceholder')}
                value={workingText}
                readOnly={pendingImport !== null}
                onChange={(event) => {
                  if (pendingImport === null) {
                    setDraftText(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))
                  }
                }}
              />
              {hasUnsavedDraft && pendingImport === null && (
                <p className="text-xs text-muted-foreground">{t('resume.draftPersisted')}</p>
              )}
              {hasUnsavedDraft && pendingImport === null && (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={saving}
                  onClick={() => void persistSaved(draftText, 'Manual save')}
                >
                  {saving ? t('apps.saving') : t('resume.masterSave')}
                </Button>
              )}
            </div>

            {!hideLanguagePicker && (
              <div className="space-y-2">
                <Label htmlFor="resumeLanguage">{t('apps.aiLanguageLabel')}</Label>
                <select
                  id="resumeLanguage"
                  className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
                  value={resumeLanguage}
                  onChange={(e) => setResumeLanguage(e.target.value as ResumeOutputLanguage)}
                >
                  {LANG_CYCLE.map((code) => (
                    <option key={code} value={code}>
                      {LANG_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {error && (
              <div className="space-y-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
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
                      onClick={() => resumeTextRef.current?.focus()}
                    >
                      {t('resume.scanPasteInstead')}
                    </Button>
                  </div>
                )}
                <span>
                  {t('interview.error')}: {error}
                </span>
                {timeoutMessage && retryAction && (
                  <Button type="button" size="sm" variant="outline" onClick={handleRetry}>
                    {t('resume.retry')}
                  </Button>
                )}
              </div>
            )}

            <Button type="submit" className="w-full font-bold" disabled={loading || !workingText.trim()}>
              {loading ? t('resume.reviewing') : t('resume.reviewSubmit')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {(loading || rewriteLoading) && (
          <Card className="border-0 shadow-sm">
            <CardContent className="pt-6">
              <p className="text-sm font-medium" role="status">
                {progressStage || (rewriteLoading ? 'Tailoring from your resume only' : 'Reviewing your resume')}
              </p>
              {activeModelHint ? (
                <p className="mt-1 text-xs text-muted-foreground">Model: {activeModelHint}</p>
              ) : null}
              <ol className="mt-3 space-y-1 text-xs text-muted-foreground">
                {[
                  'Check the resume and job description',
                  'Ask the model, then the next model if that one is busy',
                  rewriteLoading ? 'Keep only facts from your resume' : 'Show review notes',
                ].map((label, index) => {
                  const step = index + 1
                  const active = progressStep === step || (progressStep === 0 && step === 1)
                  return (
                    <li
                      key={label}
                      className={active ? 'font-medium text-foreground' : undefined}
                      aria-current={active ? 'step' : undefined}
                    >
                      {step}. {label}
                    </li>
                  )
                })}
              </ol>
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
                        : t('resume.lengthOnePage')}{' '}
                    ({review.metrics.wordCount} {t('resume.words')})
                  </p>
                )}
                <NoteList title={t('resume.lookTitle')} items={review.lookNotes} />
                <NoteList title={t('resume.lengthTitle')} items={review.lengthNotes} />
                <NoteList title={t('resume.wordingTitle')} items={review.wordingNotes} />
                <NoteList title={t('resume.missingTitle')} items={review.missingFromJob} />
                <ol className="space-y-3">
                  {review.priorityFixes.map((fix, index) => (
                    <li key={`${fix.priority}-${fix.title}`} className="rounded-lg border p-3">
                      <p className="font-semibold">
                        {index + 1}. {fix.title}
                      </p>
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
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => {
                    setReview(null)
                    setResult(null)
                  }}
                >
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
                    <Button
                      type="button"
                      className="w-full"
                      disabled={!acknowledged || rewriteLoading}
                      onClick={() => void handleRewrite()}
                    >
                      {t('resume.improveNow')}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {result && !rewriteLoading && (
          <Card
            className={`border-0 shadow-sm${staleTailorResult ? ' opacity-60' : ''}`}
            data-stale-tailor={staleTailorResult ? 'true' : undefined}
          >
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div className="min-w-0 space-y-1">
                {staleTailorResult ? (
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('resume.previousResult')}
                  </p>
                ) : null}
                <CardTitle>{t('resume.tailoredTitle')}</CardTitle>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!tailoredDraft.trim()}
                  title={!tailoredDraft.trim() ? t('resume.pdfNeedsText') : undefined}
                  onClick={() => void handleDownloadPdf()}
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('resume.pdfButton')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={!tailoredDraft.trim()}
                  title={!tailoredDraft.trim() ? t('resume.pdfNeedsText') : undefined}
                  onClick={() =>
                    downloadResumeDocx(
                      tailoredDraft,
                      resumeDocxFilename({
                        name: guessResumeName(tailoredDraft),
                        company,
                      }),
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('resume.downloadDocx')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!tailoredDraft.trim()}
                  onClick={() => void handleCopy()}
                >
                  {copied ? t('resume.copiedButton') : t('resume.copyButton')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <Progress value={result.atsScore} className="flex-1" />
                  <span className="text-2xl font-black">{result.atsScore}%</span>
                </div>
                <p className="text-sm font-medium">{t('resume.scoreBreakdown')}</p>
                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <ScoreRow label={t('resume.scoreKeywords')} value={result.scoreBreakdown.keywords} />
                  <ScoreRow label={t('resume.scoreImpact')} value={result.scoreBreakdown.impact} />
                  <ScoreRow label={t('resume.scoreStructure')} value={result.scoreBreakdown.structure} />
                  <ScoreRow label={t('resume.scoreRelevance')} value={result.scoreBreakdown.relevance} />
                </div>
                <SkillLists
                  matchedTitle={t('resume.scoreKeywordsHit')}
                  missedTitle={t('resume.scoreKeywordsMissed')}
                  matched={result.matchedSkills}
                  missed={result.missingSkills}
                />
              </div>

              {tailorChanges.length > 0 && (
                <div className="space-y-3">
                  <p className="text-sm font-medium">Suggested changes</p>
                  <ul className="space-y-3">
                    {tailorChanges.map((change) => (
                      <li key={change.id} className="rounded-lg border p-3 text-sm">
                        <p className="text-muted-foreground line-through">{change.before}</p>
                        <p className="mt-1 font-medium">{change.after}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{change.why}</p>
                        <div className="mt-2 flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={change.status === 'accepted' ? 'default' : 'outline'}
                            onClick={() => updateChangeStatus(change.id, 'accepted')}
                          >
                            {t('resume.acceptChange')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={change.status === 'rejected' ? 'destructive' : 'outline'}
                            onClick={() => updateChangeStatus(change.id, 'rejected')}
                          >
                            {t('resume.rejectChange')}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="tailored-draft">{t('resume.editableDraft')}</Label>
                <textarea
                  id="tailored-draft"
                  className="min-h-40 w-full rounded-[var(--radius-input)] border bg-background p-3 text-sm"
                  value={tailoredDraft}
                  onChange={(event) => setTailoredDraft(event.target.value.slice(0, RESUME_INPUT_MAX_CHARS))}
                />
                <Button
                  type="button"
                  className="w-full"
                  disabled={savingTailored || !tailoredDraft.trim()}
                  onClick={() => void saveTailoredToJob()}
                >
                  {savingTailored ? t('apps.saving') : t('resume.saveToJob')}
                </Button>
              </div>

              {(docsWritebackOn || canvaWritebackOn) && (
                <div className="space-y-2">
                  {docsWritebackOn ? (
                    <div className="space-y-2">
                      <Label htmlFor="tailor-docs-writeback-url">{t('resume.googleDocsLabel')}</Label>
                      <input
                        id="tailor-docs-writeback-url"
                        type="url"
                        className="min-h-11 h-11 w-full rounded-[var(--radius-input)] border bg-background px-3 text-sm"
                        placeholder={t('resume.googleDocsPlaceholder')}
                        value={docsUrl}
                        onChange={(event) => setDocsUrl(event.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={writebackBusy || !docsUrl.trim()}
                        onClick={() => void writeBack('docs')}
                      >
                        {t('resume.writebackDocs')}
                      </Button>
                    </div>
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
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

function ScoreRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
      <span>{label}</span>
      <span className="font-semibold">{value}%</span>
    </div>
  )
}

function SkillLists({
  matchedTitle,
  missedTitle,
  matched,
  missed,
}: {
  matchedTitle: string
  missedTitle: string
  matched: string[]
  missed: string[]
}) {
  if (!matched.length && !missed.length) return null
  return (
    <div className="grid gap-2 text-xs sm:grid-cols-2">
      {matched.length > 0 && (
        <div>
          <p className="font-medium">{matchedTitle}</p>
          <p className="text-muted-foreground">{matched.join(', ')}</p>
        </div>
      )}
      {missed.length > 0 && (
        <div>
          <p className="font-medium">{missedTitle}</p>
          <p className="text-muted-foreground">{missed.join(', ')}</p>
        </div>
      )}
    </div>
  )
}