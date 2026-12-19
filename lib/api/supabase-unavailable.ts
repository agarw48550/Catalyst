import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'

export const DATA_UNAVAILABLE_MESSAGE =
  'Saved jobs, resumes, and interviews are temporarily unavailable. Please try again later.'

export function isMissingSupabaseEnv(error: unknown): boolean {
  return error instanceof Error && /Missing Supabase environment variables/i.test(error.message)
}

export function dataUnavailableResponse() {
  return NextResponse.json(apiErrorBody('DATA_UNAVAILABLE', DATA_UNAVAILABLE_MESSAGE), {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  })
}
