import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { looksLikeResume } from '@/lib/resume/looks-like-resume'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('master_resumes')
      .select('resume_text, structured_json, updated_at')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      return NextResponse.json(apiErrorBody('LOAD_FAILED', 'Could not load your saved resume.'), { status: 500 })
    }

    return NextResponse.json(
      {
        resumeText: data?.resume_text?.trim() || null,
        structured: data?.structured_json ?? null,
        updatedAt: data?.updated_at ?? null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Failed to load master resume'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'LOAD_FAILED', status === 401 ? 'Please sign in again.' : 'Could not load your saved resume.'),
      { status },
    )
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await request.json()
    const resumeText = typeof body.resumeText === 'string' ? body.resumeText.trim() : ''
    const structured = body.structured ?? null

    const MASTER_RESUME_MAX_CHARS = 50_000
    if (!resumeText || resumeText.length > MASTER_RESUME_MAX_CHARS || !looksLikeResume(resumeText)) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          resumeText.length > MASTER_RESUME_MAX_CHARS
            ? 'Resume text must be 50,000 characters or fewer.'
            : 'Save a real resume. Empty text or placeholders will not replace your saved resume.',
        ),
        { status: 400 },
      )
    }

    const supabase = await createSupabaseServerClient()
    const { data: existing } = await supabase
      .from('master_resumes')
      .select('resume_text')
      .eq('user_id', userId)
      .maybeSingle()

    if (existing?.resume_text && looksLikeResume(existing.resume_text) && !looksLikeResume(resumeText)) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'That text does not look like a resume, so the saved resume was left unchanged.'),
        { status: 400 },
      )
    }

    const { data, error } = await supabase
      .from('master_resumes')
      .upsert(
        {
          user_id: userId,
          resume_text: resumeText,
          structured_json: structured,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .select('resume_text, structured_json, updated_at')
      .single()

    if (error) {
      return NextResponse.json(apiErrorBody('SAVE_FAILED', 'Could not save your resume.'), { status: 500 })
    }

    return NextResponse.json({
      resumeText: data.resume_text,
      structured: data.structured_json,
      updatedAt: data.updated_at,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Failed to save master resume'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', status === 401 ? 'Please sign in again.' : 'Could not save your resume.'),
      { status },
    )
  }
}
