import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond } from '@/lib/api/route-errors'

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
      return logAndRespond(masterError, { code: 'LOAD_FAILED', fallback: 'Could not load your resume.' })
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
      return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load your resume.' })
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
    return logAndRespond(error, {
      code: 'LOAD_FAILED',
      fallback: 'Could not load your resume.',
    })
  }
}
