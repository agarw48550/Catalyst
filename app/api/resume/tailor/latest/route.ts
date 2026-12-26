import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { getLatestCompleteTailorJobForApplication } from '@/lib/resume/ai-jobs'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

export const maxDuration = 30

/**
 * Restore the latest completed tailor job for an application (cross-browser).
 * Returns 204 when none exists or the jobs table is unavailable.
 */
export async function GET(request: Request) {
  try {
    const { requireClerkUserId } = await import('@/lib/supabase-clerk')
    const userId = await requireClerkUserId()
    const applicationId = new URL(request.url).searchParams.get('applicationId')?.trim() || ''
    if (!applicationId || !/^[0-9a-f-]{36}$/i.test(applicationId)) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid application id.'), {
        status: 400,
      })
    }

    const job = await getLatestCompleteTailorJobForApplication(applicationId, userId)
    if (!job || !job.result) {
      return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
    }

    return NextResponse.json(
      {
        jobId: job.id,
        status: job.status,
        result: job.result,
        model: job.model,
        sourceResumeText:
          typeof (job.input as { resumeText?: unknown })?.resumeText === 'string'
            ? (job.input as { resumeText: string }).resumeText
            : null,
      },
      {
        headers: {
          'X-AI-Model': job.model || '',
          'X-AI-Mode': 'async',
          'Cache-Control': 'no-store',
        },
      },
    )
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to load tailor job'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'LOAD_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not load the latest tailor result.',
      ),
      { status },
    )
  }
}
