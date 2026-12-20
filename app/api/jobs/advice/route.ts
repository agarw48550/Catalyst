import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { executeAITask } from '@/lib/ai'
import { buildJobAdvicePrompt, type AdviceLanguage } from '@/lib/jobs/advice'
import { EXPERIENCE_LEVELS, JOB_TYPES, POSTED_WITHIN, WORKPLACES } from '@/lib/jobs/filters'

export const maxDuration = 30

const ADVICE_AI_TIMEOUT_MS = 25_000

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

export async function POST(request: Request) {
  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid input. Please check your entries and try again.' }, { status: 400 })
  }

  const parsed = adviceSchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid input. Please check your entries and try again.' },
      { status: 400 }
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
    return NextResponse.json(
      {
        advice: result.text,
        model: result.model,
        usedResume: Boolean(parsed.data.resumeText?.trim()),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error: unknown) {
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