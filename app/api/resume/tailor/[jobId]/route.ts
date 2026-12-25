import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { getResumeAiJobForUser } from '@/lib/resume/ai-jobs'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

export const maxDuration = 30

type RouteContext = { params: Promise<{ jobId: string }> }

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { requireClerkUserId } = await import('@/lib/supabase-clerk')
    const userId = await requireClerkUserId()
    const { jobId } = await context.params
    if (!jobId || !/^[0-9a-f-]{36}$/i.test(jobId)) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid job id.'), { status: 400 })
    }

    const job = await getResumeAiJobForUser(jobId, userId)
    if (!job) {
      return NextResponse.json(apiErrorBody('LOAD_FAILED', 'Tailor job not found.'), { status: 404 })
    }

    if (job.status === 'complete' && job.result) {
      return NextResponse.json(
        {
          jobId: job.id,
          status: job.status,
          result: job.result,
          model: job.model,
        },
        {
          headers: {
            'X-AI-Model': job.model || '',
            'X-AI-Mode': 'async',
            'Cache-Control': 'no-store',
          },
        },
      )
    }

    if (job.status === 'failed') {
      const code = job.error_code || 'TAILOR_FAILED'
      const message = job.error_message || 'Could not tailor this resume. Try again in a moment.'
      const status = code === 'AI_BUSY' ? 503 : code === 'OFF_TOPIC' ? 422 : code === 'AI_INVALID_FORMAT' ? 502 : 500
      const safeCode =
        code === 'AI_BUSY' || code === 'OFF_TOPIC' || code === 'AI_INVALID_FORMAT'
          ? code
          : 'TAILOR_FAILED'
      return NextResponse.json(
        {
          ...apiErrorBody(safeCode, message),
          jobId: job.id,
          status: job.status,
        },
        { status, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return NextResponse.json(
      {
        jobId: job.id,
        status: job.status,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to load tailor job'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'TAILOR_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not load this tailor job.',
      ),
      { status },
    )
  }
}
