import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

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
      return NextResponse.json({ error: error.message }, { status: 500 })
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
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await request.json()
    const resumeText = typeof body.resumeText === 'string' ? body.resumeText : ''
    const structured = body.structured ?? null

    const supabase = await createSupabaseServerClient()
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
      return NextResponse.json({ error: error.message }, { status: 500 })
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
    return NextResponse.json({ error: message }, { status })
  }
}
