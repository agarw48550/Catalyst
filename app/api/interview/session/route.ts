import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { interviewSessionUpdateSchema } from '@/lib/validations'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { logAndRespond } from '@/lib/api/route-errors'
import { apiErrorBody } from '@/lib/api/error-codes'

export async function PATCH(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const raw = await request.json()
    const parsed = interviewSessionUpdateSchema.safeParse(raw)

    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const { sessionId, transcript, status } = parsed.data
    const supabase = await createSupabaseServerClient()

    const updates: Record<string, unknown> = {}
    if (transcript) updates.transcript = transcript
    if (status) {
      updates.status = status
      if (status === 'completed') updates.completed_at = new Date().toISOString()
    }

    const { data, error } = await supabase
      .from('interview_sessions')
      .update(updates)
      .eq('id', sessionId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not update interview session.' })
    }
    if (!data) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Interview session not found.'), { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    return logAndRespond(error, { fallback: 'Could not update interview session.' })
  }
}
