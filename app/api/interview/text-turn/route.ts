import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { callOpenRouter, cleanAIResponse, JOBS_LIGHTNING_MODEL } from '@/lib/ai/openrouter'
import { requireClerkUserId, createSupabaseServerClient } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { LANGUAGE_NAMES } from '@/lib/i18n/languages'

const bodySchema = z.object({
  applicationId: z.string().min(1),
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['interviewer', 'candidate']),
        text: z.string().min(1).max(4000),
      })
    )
    .max(24)
    .default([]),
  language: z.string().optional().default('en'),
})

export async function POST(request: Request) {
  try {
    await requireClerkUserId()
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid interview turn'), { status: 400 })
    }

    const { applicationId, message, history, language } = parsed.data
    const supabase = await createSupabaseServerClient()
    const { data: application, error } = await supabase
      .from('job_applications')
      .select('job_title, company, job_description, resume_text, language')
      .eq('id', applicationId)
      .maybeSingle()

    if (error || !application) {
      return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Saved job not found'), { status: 404 })
    }
    if (!application.resume_text?.trim()) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Add a resume before practising the interview.'),
        { status: 400 }
      )
    }

    const languageName = LANGUAGE_NAMES[(language || application.language || 'en') as keyof typeof LANGUAGE_NAMES] || 'English'
    const transcript = history
      .map((turn) => `${turn.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${turn.text}`)
      .join('\n')

    const prompt = `You are a calm hiring interviewer for a ${application.job_title} role at ${application.company || 'the company'}.
Speak in ${languageName}. Ask one question at a time. Keep replies short (2–4 sentences).
Use the candidate resume and job description. Do not invent employers.
If this is the first turn, greet briefly and ask the first question.
After several answers, give brief coaching and ask the next question.

JOB DESCRIPTION:
${String(application.job_description || '').slice(0, 2500)}

RESUME:
${String(application.resume_text || '').slice(0, 3500)}

HISTORY:
${transcript || '(none yet)'}

CANDIDATE JUST SAID:
${message}

Reply as the interviewer only.`

    const result = await callOpenRouter({
      prompt,
      model: JOBS_LIGHTNING_MODEL,
      maxTokens: 500,
    })

    return NextResponse.json({
      reply: cleanAIResponse(result.text).trim(),
      model: result.model,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Interview turn failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'REPORT_FAILED', message),
      { status }
    )
  }
}
