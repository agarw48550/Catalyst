'use client'

import { useEffect, useState } from 'react'
import type { TranslationKey } from '@/lib/i18n/translations'

export type ResumeParseStage = 'idle' | 'uploading' | 'reading' | 'structuring'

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
