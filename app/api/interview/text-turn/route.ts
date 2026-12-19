import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { callOpenRouter, cleanProseResponse, JOBS_LIGHTNING_MODEL } from '@/lib/ai/openrouter'
import { generateWithFallback } from '@/lib/ai/gemini'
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

async function generateInterviewReply(prompt: string): Promise<{ reply: string; model: string }> {
  const openRouterKey = process.env.OPENROUTER_API_KEY
  if (openRouterKey) {
    try {
      const result = await callOpenRouter({
        prompt,
        model: JOBS_LIGHTNING_MODEL,
        maxTokens: 500,
        temperature: 0.5,
      })
      const reply = cleanProseResponse(result.text)
      if (reply) return { reply, model: result.model }
      console.warn('[interview.text-turn] OpenRouter returned empty prose')
    } catch (error) {
      console.warn('[interview.text-turn] OpenRouter failed; trying Gemini', error)
    }
  }

  const gemini = await generateWithFallback({
    prompt,
    model: 'gemma-4-31b-it',
    maxTokens: 500,
    temperature: 0.5,
  })
  const reply = cleanProseResponse(gemini.text)
  if (!reply) {
    throw new Error('EMPTY_INTERVIEW_REPLY')
  }
  return { reply, model: gemini.model }
}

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

    const languageName =
      LANGUAGE_NAMES[(language || application.language || 'en') as keyof typeof LANGUAGE_NAMES] || 'English'
    const transcript = history
      .map((turn) => `${turn.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${turn.text}`)
      .join('\n')

    const prompt = `You are a calm hiring interviewer for a ${application.job_title} role at ${application.company || 'the company'}.
Speak in ${languageName}. Ask one question at a time. Keep replies short (2–4 sentences).
Use the candidate resume and job description. Do not invent employers.
If this is the first turn, greet briefly and ask the first question.
After several answers, give brief coaching and ask the next question.
Reply in plain text only — no JSON, no markdown fences, no XML tags.

JOB DESCRIPTION:
${String(application.job_description || '').slice(0, 2500)}

RESUME:
${String(application.resume_text || '').slice(0, 3500)}

HISTORY:
${transcript || '(none yet)'}

CANDIDATE JUST SAID:
${message}

Reply as the interviewer only.`

    const { reply, model } = await generateInterviewReply(prompt)
    return NextResponse.json({ reply, model })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Interview turn failed'
    if (message === 'Unauthorized') {
      return NextResponse.json(apiErrorBody('UNAUTHORIZED', 'Please sign in and try again.'), { status: 401 })
    }
    if (message === 'EMPTY_INTERVIEW_REPLY' || /OpenRouter API key not configured/i.test(message)) {
      return NextResponse.json(
        apiErrorBody('TEXT_INTERVIEW_FAILED', 'Text practice could not get a reply from the AI. Please try again.'),
        { status: 502 }
      )
    }
    console.error('[interview.text-turn] failed', message)
    return NextResponse.json(
      apiErrorBody('TEXT_INTERVIEW_FAILED', 'Text practice could not continue. Please try again.'),
      { status: 502 }
    )
  }
}
