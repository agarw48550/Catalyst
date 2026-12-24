import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'

export const AI_PROVIDERS_BUSY_MESSAGE =
  'AI_PROVIDERS_BUSY: All AI providers exhausted (Gemini, OpenRouter). Please try again later.'

export function isAiBusyError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /AI_PROVIDERS_BUSY|All AI providers exhausted/i.test(message)
}

export function aiBusyResponse() {
  return NextResponse.json(
    apiErrorBody('AI_BUSY', 'AI is busy, try again later.'),
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )
}
