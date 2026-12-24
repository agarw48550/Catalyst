import { isApiErrorCode, type ApiErrorCode } from '@/lib/api/error-codes'
import type { TranslationKey } from '@/lib/i18n/translations'

type Translate = (key: TranslationKey) => string

const FALLBACK_KEY: Record<ApiErrorCode, TranslationKey> = {
  NO_FILE: 'apiError.NO_FILE',
  NOT_PDF: 'apiError.NOT_PDF',
  FILE_TOO_LARGE: 'apiError.FILE_TOO_LARGE',
  PDF_EXTRACT_FAILED: 'apiError.PDF_EXTRACT_FAILED',
  PDF_PARSE_FAILED: 'apiError.PDF_PARSE_FAILED',
  INVALID_INPUT: 'apiError.INVALID_INPUT',
  APPLICATION_NOT_FOUND: 'apiError.APPLICATION_NOT_FOUND',
  JOB_DESCRIPTION_REQUIRED: 'apiError.JOB_DESCRIPTION_REQUIRED',
  OFF_TOPIC: 'apiError.OFF_TOPIC',
  AI_INVALID_JSON: 'apiError.AI_INVALID_JSON',
  AI_INVALID_FORMAT: 'apiError.AI_INVALID_FORMAT',
  AI_BUSY: 'apiError.AI_BUSY',
  TAILOR_FAILED: 'apiError.TAILOR_FAILED',
  REVIEW_FAILED: 'apiError.REVIEW_FAILED',
  REWRITE_CONSENT_REQUIRED: 'apiError.REWRITE_CONSENT_REQUIRED',
  REPORT_FAILED: 'apiError.REPORT_FAILED',
  UNAUTHORIZED: 'apiError.UNAUTHORIZED',
  JOB_MATCH_FAILED: 'apiError.JOB_MATCH_FAILED',
  JOB_ADVICE_FAILED: 'apiError.JOB_ADVICE_FAILED',
  DATA_UNAVAILABLE: 'apiError.DATA_UNAVAILABLE',
  SAVE_FAILED: 'apiError.SAVE_FAILED',
  LOAD_FAILED: 'apiError.LOAD_FAILED',
  TEXT_INTERVIEW_FAILED: 'apiError.TEXT_INTERVIEW_FAILED',
  INVALID_GOOGLE_DOC_URL: 'apiError.INVALID_GOOGLE_DOC_URL',
  GOOGLE_DOC_NOT_SHARED: 'apiError.GOOGLE_DOC_NOT_SHARED',
  GOOGLE_DOC_IMPORT_FAILED: 'apiError.GOOGLE_DOC_IMPORT_FAILED',
}

export function resolveApiError(
  payload: { errorCode?: unknown; error?: unknown } | null | undefined,
  t: Translate,
  fallbackKey: TranslationKey,
): string {
  if (payload && isApiErrorCode(payload.errorCode)) {
    return t(FALLBACK_KEY[payload.errorCode])
  }
  if (payload && typeof payload.error === 'string' && payload.error.trim()) {
    return payload.error
  }
  return t(fallbackKey)
}
