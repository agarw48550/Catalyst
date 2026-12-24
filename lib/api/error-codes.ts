/**
 * Stable API error codes. APIs return `errorCode`; clients map via i18n `apiError.<CODE>`.
 * Optional English `error` may still be returned for logs/back-compat.
 */
export const API_ERROR_CODES = [
  'NO_FILE',
  'NOT_PDF',
  'FILE_TOO_LARGE',
  'PDF_EXTRACT_FAILED',
  'PDF_PARSE_FAILED',
  'INVALID_INPUT',
  'APPLICATION_NOT_FOUND',
  'JOB_DESCRIPTION_REQUIRED',
  'OFF_TOPIC',
  'AI_INVALID_JSON',
  'AI_INVALID_FORMAT',
  'AI_BUSY',
  'TAILOR_FAILED',
  'REVIEW_FAILED',
  'REWRITE_CONSENT_REQUIRED',
  'REPORT_FAILED',
  'UNAUTHORIZED',
  'JOB_MATCH_FAILED',
  'JOB_ADVICE_FAILED',
  'DATA_UNAVAILABLE',
  'SAVE_FAILED',
  'LOAD_FAILED',
  'TEXT_INTERVIEW_FAILED',
  'INVALID_GOOGLE_DOC_URL',
  'GOOGLE_DOC_NOT_SHARED',
  'GOOGLE_DOC_IMPORT_FAILED',
] as const

export type ApiErrorCode = (typeof API_ERROR_CODES)[number]

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value)
}

export function apiErrorBody(code: ApiErrorCode, englishFallback: string) {
  return { errorCode: code, error: englishFallback }
}
