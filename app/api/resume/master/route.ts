import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { looksLikeResume } from '@/lib/resume/looks-like-resume'
import { resumeBuilderSchema } from '@/lib/resume/builder-schema'
import { logAndRespond } from '@/lib/api/route-errors'

const MASTER_RESUME_MAX_CHARS = 20_000

/** Accept full or partial builder JSON; reject unknown keys (strict). */
const structuredSchema = resumeBuilderSchema.partial().strict().nullable()

const putBodySchema = z.object({
  resumeText: z.string(),
  structured: structuredSchema.optional(),
})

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
      return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load your saved resume.' })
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
    return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load your saved resume.' })
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireClerkUserId()
    let raw: unknown
    try {
      raw = await request.json()
    } catch {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid JSON body.'), { status: 400 })
    }

    const parsedBody = putBodySchema.safeParse(raw)
    if (!parsedBody.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsedBody.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const resumeText = parsedBody.data.resumeText.trim()
    const structured = parsedBody.data.structured ?? null

    if (!resumeText || resumeText.length > MASTER_RESUME_MAX_CHARS || !looksLikeResume(resumeText)) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          resumeText.length > MASTER_RESUME_MAX_CHARS
            ? 'Resume text must be 20,000 characters or fewer.'
            : 'Save a real resume. Empty text or placeholders will not replace your saved resume.',
        ),
        { status: 400 },
      )
    }

    if (structured != null) {
      const structuredCheck = structuredSchema.safeParse(structured)
      if (!structuredCheck.success) {
        return NextResponse.json(
          apiErrorBody('INVALID_INPUT', 'Structured resume data is invalid.'),
          { status: 400 },
        )
      }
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
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save your resume.' })
    }

    return NextResponse.json({
      resumeText: data.resume_text,
      structured: data.structured_json,
      updatedAt: data.updated_at,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save your resume.' })
  }
}
