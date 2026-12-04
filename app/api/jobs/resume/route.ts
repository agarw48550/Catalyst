import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('job_applications')
      .select('resume_text')
      .eq('user_id', userId)
      .not('resume_text', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const resumeText = data?.resume_text?.trim() || ''
    if (!resumeText) {
      return NextResponse.json({ error: 'No saved resume yet.' }, { status: 404 })
    }

    return NextResponse.json({ resumeText }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load resume'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
