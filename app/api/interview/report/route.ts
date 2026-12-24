import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { generateGeminiOnly } from '@/lib/ai/gemini'
import { callOpenRouter, OPENROUTER_CHAT_MODELS } from '@/lib/ai/openrouter'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { buildInterviewReportPrompt, type InterviewReport } from '@/lib/interview/prompts'
import { resumeOutputLanguageSchema } from '@/lib/validations'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  or: 'Odia',
  zh: 'Chinese',
  ta: 'Tamil',
  ms: 'Malay',
  es: 'Spanish',
  fr: 'French',
  ar: 'Arabic',
  sw: 'Swahili',
} as const

const GEMINI_REPORT_TIMEOUT_MS = 12_000
const OPENROUTER_REPORT_TIMEOUT_MS = 8_000

const reportRequestSchema = z.object({
  sessionId: z.string().uuid().optional(),
  jobTitle: z.string().max(200).optional().default(''),
  company: z.string().max(200).optional().default(''),
  difficulty: z.string().max(20).optional().default('normal'),
  language: resumeOutputLanguageSchema.optional().default('en'),
  transcript: z.array(z.object({
    role: z.enum(['user', 'model', 'interviewer', 'candidate']),
    text: z.string(),
  })).min(1),
})

function cleanAIResponse(text: string): string {
  let cleaned = text.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
  }
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1)
  }
  return cleaned
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function logReportGenerationFailure(provider: string, error: unknown) {
  const message = error instanceof Error ? error.message : 'Unknown error'
  console.error(`Interview report ${provider} failed:`, message)
}

function parseReport(text: string): InterviewReport {
  const report = JSON.parse(cleanAIResponse(text)) as InterviewReport
  if (!report.summary || !Array.isArray(report.strengths)) {
    throw new Error('Invalid report shape')
  }
  if (typeof report.overallScore !== 'number') report.overallScore = 65
  report.overallScore = Math.max(0, Math.min(100, Math.round(report.overallScore)))
  report.topicsDiscussed = report.topicsDiscussed || []
  report.gaps = report.gaps || []
  report.improvements = report.improvements || []
  return report
}

function fallbackReport(transcriptLength: number): InterviewReport {
  return {
    summary: transcriptLength < 2
      ? 'Your interview ended before enough conversation was captured to score deeply. Try another full session for a richer report.'
      : 'We reviewed your practice interview and prepared starter coaching notes. Re-run if this summary feels incomplete.',
    topicsDiscussed: ['Introduction and role fit'],
    strengths: ['You showed up and completed a live practice session'],
    gaps: ['Your transcript was limited — key themes may be missing from this report'],
    improvements: [
      'Aim for fuller STAR examples (Situation, Task, Action, Result)',
      'Practice quantifying impact with numbers where possible',
      'Complete a full-length session so coaching can be more specific',
    ],
    overallScore: transcriptLength < 2 ? 40 : 60,
  }
}

function normalizeTranscript(
  transcript: Array<{ role: 'user' | 'model' | 'interviewer' | 'candidate'; text: string }>
): Array<{ role: 'user' | 'model'; text: string }> {
  return transcript.map((entry) => ({
    role: entry.role === 'model' || entry.role === 'interviewer' ? 'model' : 'user',
    text: entry.text,
  }))
}

async function generateCoachingReport(prompt: string): Promise<{ report: InterviewReport; model: string } | null> {
  try {
    const gemini = await withTimeout(
      generateGeminiOnly({
        prompt,
        maxTokens: 2048,
        temperature: 0.4,
        modelCandidates: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemma-4-31b-it'],
      }),
      GEMINI_REPORT_TIMEOUT_MS,
      'Gemini report',
    )
    const report = parseReport(gemini.text)
    return { report, model: gemini.model }
  } catch (error) {
    logReportGenerationFailure('Gemini', error)
  }

  if (process.env.OPENROUTER_API_KEY) {
    for (const model of OPENROUTER_CHAT_MODELS) {
      try {
        const result = await withTimeout(
          callOpenRouter({
            prompt,
            model,
            maxTokens: 2048,
            temperature: 0.4,
            excludeReasoning: true,
          }),
          OPENROUTER_REPORT_TIMEOUT_MS,
          `OpenRouter ${model}`,
        )
        const report = parseReport(result.text)
        return { report, model: result.model }
      } catch (error) {
        logReportGenerationFailure(`OpenRouter ${model}`, error)
      }
    }
  }

  return null
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `interview:report:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many interview reports. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }
    const raw = await request.json()
    const parsed = reportRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const { sessionId, jobTitle, company, difficulty, language } = parsed.data
    const transcript = normalizeTranscript(parsed.data.transcript)

    const prompt = buildInterviewReportPrompt({
      jobTitle: jobTitle || 'Candidate',
      company: company || 'Company',
      difficulty,
      languageName: LANGUAGE_NAMES[language],
      transcript,
    })

    const generated = await generateCoachingReport(prompt)
    const fallback = !generated
    const report = generated?.report || fallbackReport(transcript.length)

    if (sessionId) {
      try {
        const supabase = await createSupabaseServerClient()
        await supabase
          .from('interview_sessions')
          .update({
            transcript,
            feedback: report,
            status: 'completed',
            completed_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId)
      } catch (error) {
        if (isMissingSupabaseEnv(error)) {
          // Text practice can still return a report when voice session storage is offline.
        } else {
          console.error('Interview report session save failed')
        }
      }
    }

    return NextResponse.json({
      report,
      fallback,
      model: generated?.model,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const { aiBusyResponse, isAiBusyError } = await import('@/lib/api/ai-busy')
    if (isAiBusyError(error)) return aiBusyResponse()
    const message = error instanceof Error ? error.message : 'Failed to generate report'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'REPORT_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not generate the interview report.',
      ),
      { status },
    )
  }
}
