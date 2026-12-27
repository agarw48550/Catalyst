import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { getResumeAiJobForUser } from '@/lib/resume/ai-jobs'
import type { PdfParseJobResult } from '@/lib/resume/mineru-jobs'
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
    if (!job || job.kind !== 'resume_pdf_parse') {
      return NextResponse.json(apiErrorBody('LOAD_FAILED', 'Resume parse job not found.'), { status: 404 })
    }

    if (job.status === 'complete' && job.result) {
      const result = job.result as PdfParseJobResult
      return NextResponse.json(
        {
          jobId: job.id,
          status: job.status,
          text: result.text,
          markdown: result.markdown,
          structured: result.structured,
          extractionMethod: result.extractionMethod,
          upgraded: Boolean(result.upgraded) && Boolean(String(result.text || '').trim()),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    if (job.status === 'failed') {
      return NextResponse.json(
        {
          jobId: job.id,
          status: job.status,
          upgraded: false,
          errorCode: job.error_code || 'PDF_EXTRACT_FAILED',
          error: 'Could not read this scanned resume. Try again, or paste the resume text instead.',
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return NextResponse.json(
      { jobId: job.id, status: job.status },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to load parse job'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'LOAD_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not load this resume parse job.',
      ),
      { status },
    )
  }
}
