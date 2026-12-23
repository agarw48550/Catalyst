import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()

    const { data: master, error: masterError } = await supabase
      .from('master_resumes')
      .select('resume_text')
      .eq('user_id', userId)
      .maybeSingle()

    if (masterError) {
      return NextResponse.json({ error: masterError.message }, { status: 500 })
    }

    const masterText = master?.resume_text?.trim() || ''
    if (masterText) {
      return NextResponse.json(
        { resumeText: masterText, source: 'master' },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const { data, error } = await supabase
      .from('job_applications')
      .select('resume_text, updated_at')
      .eq('user_id', userId)
      .neq('resume_text', '')
      .order('updated_at', { ascending: false })
      .limit(8)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const resumeText = (data ?? []).map((row) => row.resume_text?.trim() || '').find(Boolean) || null
    return NextResponse.json(
      { resumeText, source: resumeText ? 'application' : null },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to load resume'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
