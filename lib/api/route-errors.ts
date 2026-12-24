import { NextResponse } from 'next/server'
import { aiBusyResponse, isAiBusyError } from '@/lib/api/ai-busy'
import { apiErrorBody, type ApiErrorCode } from '@/lib/api/error-codes'

/** Log details server-side; return a stable generic message to the client. */
export function logAndRespond(
  error: unknown,
  options: {
    code?: ApiErrorCode
    fallback: string
    status?: number
  },
) {
  if (isAiBusyError(error)) return aiBusyResponse()
  const detail = error instanceof Error ? error.message : String(error)
  console.error('[api]', options.fallback, detail)
  const status = options.status ?? (detail === 'Unauthorized' ? 401 : 500)
  const code = options.code ?? (status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT')
  const message =
    status === 401 ? 'Please sign in again.' : options.fallback
  return NextResponse.json(apiErrorBody(code, message), { status })
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function parseUuidParam(id: string | undefined | null): string | null {
  if (!id || typeof id !== 'string') return null
  const trimmed = id.trim()
  return UUID_RE.test(trimmed) ? trimmed : null
}
