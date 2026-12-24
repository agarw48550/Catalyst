import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { executeAITask } from '@/lib/ai'
import { supabaseAdmin } from '@/config/supabase'
import { buildJobAdvicePrompt, type AdviceLanguage } from '@/lib/jobs/advice'
import { EXPERIENCE_LEVELS, JOB_TYPES, POSTED_WITHIN, WORKPLACES } from '@/lib/jobs/filters'
import { clientIpFromRequest } from '@/lib/security/request-ip'
import {
  consumeDailyBudget,
  enforceRateLimit,
  hashRateKey,
  rateLimitHeaders,
} from '@/lib/security/rate-limit'

export const maxDuration = 30

const ADVICE_AI_TIMEOUT_MS = 25_000
const ADVICE_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const IP_LIMIT = 8
const IP_WINDOW_MS = 60_000
const DAILY_BUDGET = 400

const adviceSchema = z.object({
  language: z.enum(['en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw']).default('en'),
  resumeText: z.string().max(12000).optional(),
  preferences: z
    .object({
      query: z.string().max(120).optional(),
      location: z.string().max(80).optional(),
      workplace: z.enum(WORKPLACES).optional(),
      jobType: z.enum(JOB_TYPES).optional(),
      experience: z.enum(EXPERIENCE_LEVELS).optional(),
      salaryMin: z.number().nullable().optional(),
      salaryMax: z.number().nullable().optional(),
      postedWithin: z.enum(POSTED_WITHIN).optional(),
      page: z.number().optional(),
    })
    .optional(),
  job: z.object({
    title: z.string().trim().min(1).max(200),
    company: z.string().trim().min(1).max(200),
    location: z.string().max(200).nullable().optional(),
    description: z.string().max(8000).default(''),
    salary: z.string().max(160).nullable().optional(),
  }),
})

function withAdviceTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('JOB_ADVICE_TIMEOUT')), ADVICE_AI_TIMEOUT_MS)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** Cache key includes resume + prefs so personalised advice never crosses users. */
function adviceCacheKey(input: z.infer<typeof adviceSchema>): string {
  const material = [
    input.language,
    input.job.title.trim().toLowerCase(),
    input.job.company.trim().toLowerCase(),
    (input.job.description || '').slice(0, 2000),
    (input.resumeText || '').trim().slice(0, 8000),
    JSON.stringify(input.preferences || {}),
  ].join('|')
  return hashRateKey(['advice', createHash('sha256').update(material).digest('hex')])
}

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request)
  const ipLimit = await enforceRateLimit({
    key: `advice:ip:${ip}`,
    limit: IP_LIMIT,
    windowMs: IP_WINDOW_MS,
  })
  if (!ipLimit.allowed) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Too many advice requests. Please wait a minute and try again.'),
      { status: 429, headers: rateLimitHeaders(ipLimit, IP_LIMIT) },
    )
  }

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Invalid input. Please check your entries and try again.'),
      { status: 400 },
    )
  }

  const parsed = adviceSchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      apiErrorBody(
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Invalid input. Please check your entries and try again.',
      ),
      { status: 400 },
    )
  }

  const cacheKey = adviceCacheKey(parsed.data)
  if (supabaseAdmin) {
    try {
      const { data: cached } = await supabaseAdmin
        .from('job_advice_cache')
        .select('advice, model, expires_at')
        .eq('cache_key', cacheKey)
        .maybeSingle()
      if (cached?.advice && new Date(cached.expires_at).getTime() > Date.now()) {
        return NextResponse.json(
          {
            advice: cached.advice,
            model: cached.model || 'cache',
            usedResume: Boolean(parsed.data.resumeText?.trim()),
            cached: true,
          },
          { headers: { 'Cache-Control': 'private, max-age=60' } },
        )
      }
    } catch {
      console.error('[jobs.advice] cache read failed')
    }
  }

  // Only spend the daily AI budget on cache misses that will call the model.
  const budget = await consumeDailyBudget({ name: 'job-advice', limit: DAILY_BUDGET })
  if (!budget.allowed) {
    return NextResponse.json(
      apiErrorBody('JOB_ADVICE_FAILED', 'Daily advice budget reached. Please try again tomorrow.'),
      { status: 429, headers: rateLimitHeaders(budget, DAILY_BUDGET) },
    )
  }

  const { systemInstruction, prompt } = buildJobAdvicePrompt({
    job: parsed.data.job,
    preferences: parsed.data.preferences,
    resumeText: parsed.data.resumeText,
    language: parsed.data.language as AdviceLanguage,
  })

  try {
    const result = await withAdviceTimeout(
      executeAITask('job-matching', prompt, {
        systemInstruction,
        temperature: 0.3,
        maxTokens: 1400,
      })
    )

    if (supabaseAdmin && result.text) {
      try {
        await supabaseAdmin.from('job_advice_cache').upsert(
          {
            cache_key: cacheKey,
            advice: result.text,
            model: result.model,
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + ADVICE_CACHE_TTL_MS).toISOString(),
          },
          { onConflict: 'cache_key' },
        )
      } catch {
        console.error('[jobs.advice] cache write failed')
      }
    }

    return NextResponse.json(
      {
        advice: result.text,
        model: result.model,
        usedResume: Boolean(parsed.data.resumeText?.trim()),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error: unknown) {
    const { aiBusyResponse, isAiBusyError } = await import('@/lib/api/ai-busy')
    if (isAiBusyError(error)) return aiBusyResponse()
    const timedOut = error instanceof Error && error.message === 'JOB_ADVICE_TIMEOUT'
    return NextResponse.json(
      apiErrorBody(
        'JOB_ADVICE_FAILED',
        timedOut
          ? 'Job advice took too long. Please try again.'
          : 'Could not write job advice. Please try again.'
      ),
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
