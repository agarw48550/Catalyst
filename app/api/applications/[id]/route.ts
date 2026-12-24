import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { isSavedJobActive } from '@/lib/jobs/saved-jobs'
import { jobApplicationUpdateSchema } from '@/lib/validations'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond, parseUuidParam } from '@/lib/api/route-errors'
import {
  defaultFollowUpAt,
  jobStatusSuggestsFollowUp,
  type JobTrackerStatus,
} from '@/lib/tracker/status'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const userId = await requireClerkUserId()
    const { id: rawId } = await params
    const id = parseUuidParam(rawId)
    if (!id) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid application id.'), { status: 400 })
    }
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
      .from('job_applications')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single()

    if (error || !data || !isSavedJobActive(data.updated_at)) {
      return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
    }

    await supabase
      .from('job_applications')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)

    return NextResponse.json({ application: data })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    return logAndRespond(error, { fallback: 'Could not load that application.' })
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const userId = await requireClerkUserId()
    const { id: rawId } = await params
    const id = parseUuidParam(rawId)
    if (!id) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid application id.'), { status: 400 })
    }
    const limited = await enforceRateLimit({
      key: `applications:patch:${userId}`,
      limit: 60,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many updates. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 60) },
      )
    }

    const body = await request.json().catch(() => null)
    if (body == null || typeof body !== 'object') {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid JSON body.'), { status: 400 })
    }
    const parsed = jobApplicationUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const supabase = await createSupabaseServerClient()
    const updates: Record<string, unknown> = {}
    if (parsed.data.resumeText !== undefined) updates.resume_text = parsed.data.resumeText
    if (parsed.data.language !== undefined) updates.language = parsed.data.language
    if (parsed.data.trackerStatus !== undefined) updates.tracker_status = parsed.data.trackerStatus
    if (parsed.data.followUpAt !== undefined) updates.follow_up_at = parsed.data.followUpAt
    if (parsed.data.followUpNote !== undefined) updates.follow_up_note = parsed.data.followUpNote

    if (
      parsed.data.trackerStatus &&
      jobStatusSuggestsFollowUp(parsed.data.trackerStatus as JobTrackerStatus) &&
      (parsed.data.suggestFollowUp !== false) &&
      parsed.data.followUpAt === undefined
    ) {
      const { data: existing } = await supabase
        .from('job_applications')
        .select('follow_up_at')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle()
      if (!existing?.follow_up_at) {
        updates.follow_up_at = defaultFollowUpAt()
      }
    }

    const { data, error } = await supabase
      .from('job_applications')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle()

    if (error) {
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not update that application.' })
    }
    if (!data) {
      return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
    }

    return NextResponse.json({ application: data })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    return logAndRespond(error, { fallback: 'Could not update that application.' })
  }
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const userId = await requireClerkUserId()
    const { id: rawId } = await params
    const id = parseUuidParam(rawId)
    if (!id) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid application id.'), { status: 400 })
    }
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
      .from('job_applications')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not delete that application.' })
    }
    if (!data) {
      return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    return logAndRespond(error, { fallback: 'Could not delete that application.' })
  }
}
