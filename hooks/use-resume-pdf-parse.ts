'use client'

import { useEffect, useState } from 'react'
import type { TranslationKey } from '@/lib/i18n/translations'
import type { ResumeBuilderData } from '@/lib/resume/builder-schema'

export type ResumeParseStage = 'idle' | 'uploading' | 'reading' | 'structuring'

export type MineruUpgradeResult = {
  text: string
  structured?: ResumeBuilderData
  upgraded: boolean
  failed?: boolean
  error?: string
}

export function useResumePdfParse() {
  const [pdfLoading, setPdfLoading] = useState(false)
  const [parseStage, setParseStage] = useState<ResumeParseStage>('idle')
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!pdfLoading) {
      setParseStage('idle')
      setSlow(false)
      return
    }
    setParseStage('uploading')
    const reading = window.setTimeout(() => setParseStage('reading'), 700)
    const structuring = window.setTimeout(() => setParseStage('structuring'), 4500)
    const slowTimer = window.setTimeout(() => setSlow(true), 8000)
    return () => {
      window.clearTimeout(reading)
      window.clearTimeout(structuring)
      window.clearTimeout(slowTimer)
    }
  }, [pdfLoading])

  return { pdfLoading, setPdfLoading, parseStage, slow }
}

export function resumeParseStageLabel(
  stage: ResumeParseStage,
  t: (key: TranslationKey) => string,
): string {
  if (stage === 'uploading') return t('resume.parsingUpload')
  if (stage === 'structuring') return t('resume.parsingStructure')
  if (stage === 'reading') return t('resume.parsingRead')
  return t('resume.parsingLabel')
}

export async function pollMineruResumeJob(
  jobId: string,
  opts?: { timeoutMs?: number; intervalMs?: number },
): Promise<MineruUpgradeResult | null> {
  const timeoutMs = opts?.timeoutMs ?? 100_000
  const intervalMs = opts?.intervalMs ?? 1500
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const response = await fetch(`/api/resume/parse-pdf/${jobId}`, { cache: 'no-store' })
    if (response.status === 404) return null
    if (response.ok) {
      const payload = await response.json()
      if (payload.status === 'complete') {
        return {
          text: String(payload.text || ''),
          structured: payload.structured,
          upgraded: Boolean(payload.upgraded),
        }
      }
      if (payload.status === 'failed') {
        return {
          text: '',
          upgraded: false,
          failed: true,
          error: typeof payload.error === 'string' ? payload.error : '',
        }
      }
    }
    await new Promise((resolve) => window.setTimeout(resolve, intervalMs))
  }
  return null
}
