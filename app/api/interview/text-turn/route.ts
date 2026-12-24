import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import {
  callOpenRouter,
  cleanProseResponse,
  OPENROUTER_CHAT_MODELS,
} from '@/lib/ai/openrouter'
import { generateGeminiOnly } from '@/lib/ai/gemini'
import { requireClerkUserId, createSupabaseServerClient } from '@/lib/supabase-clerk'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { LANGUAGE_NAMES } from '@/lib/i18n/languages'

export const maxDuration = 45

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

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT`)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function generateInterviewReply(prompt: string): Promise<{ reply: string; model: string }> {
  // Cold Gemini Flash often needs 8–12s. Give it room, then a non-reasoning OpenRouter chat model.
  try {
    const gemini = await withTimeout(
      generateGeminiOnly({
        prompt,
        maxTokens: 400,
        temperature: 0.5,
        modelCandidates: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemma-4-31b-it'],
      }),
      14_000,
      'GEMINI'
    )
    const reply = cleanProseResponse(gemini.text)
    console.info('[interview.text-turn] gemini', {
      status: gemini.status ?? 200,
      model: gemini.model,
      finish_reason: gemini.finishReason || (reply ? 'STOP' : 'EMPTY'),
      chars: reply.length,
    })
    if (reply) return { reply, model: gemini.model }
    console.warn('[interview.text-turn] Gemini returned empty prose')
  } catch (error) {
    console.warn('[interview.text-turn] Gemini failed; trying OpenRouter', {
      status: 'error',
      finish_reason: error instanceof Error ? error.message : 'unknown',
    })
  }

  const openRouterKey = process.env.OPENROUTER_API_KEY
  if (openRouterKey) {
    for (const model of OPENROUTER_CHAT_MODELS) {
      try {
        const result = await withTimeout(
          callOpenRouter({
            prompt,
            model,
            maxTokens: 500,
            temperature: 0.5,
            excludeReasoning: true,
          }),
          10_000,
          'OPENROUTER'
        )
        const reply = cleanProseResponse(result.text)
        console.info('[interview.text-turn] openrouter', {
          status: result.status,
          model,
          finish_reason: result.finishReason,
          chars: reply.length,
          preview: result.rawPreview,
        })
        if (reply) return { reply, model: result.model }
        console.warn('[interview.text-turn] OpenRouter returned empty prose', {
          status: result.status,
          model,
          finish_reason: result.finishReason,
          preview: result.rawPreview,
        })
      } catch (error) {
        console.warn('[interview.text-turn] OpenRouter failed', {
          model,
          status: 'error',
          finish_reason: error instanceof Error ? error.message.slice(0, 200) : 'unknown',
        })
      }
    }
  }

  throw new Error('EMPTY_INTERVIEW_REPLY')
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `interview:text-turn:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many interview turns. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }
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
      .eq('user_id', userId)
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
    const { aiBusyResponse, isAiBusyError } = await import('@/lib/api/ai-busy')
    if (isAiBusyError(error)) return aiBusyResponse()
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
