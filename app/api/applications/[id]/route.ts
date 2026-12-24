import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { isSavedJobActive } from '@/lib/jobs/saved-jobs'
import { jobApplicationUpdateSchema } from '@/lib/validations'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond, parseUuidParam } from '@/lib/api/route-errors'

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
    const body = await request.json()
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
