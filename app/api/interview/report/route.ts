import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { generateWithFallback } from '@/lib/ai/gemini'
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

const reportRequestSchema = z.object({
  sessionId: z.string().uuid(),
  jobTitle: z.string().max(200).optional().default(''),
  company: z.string().max(200).optional().default(''),
  difficulty: z.string().max(20).optional().default('normal'),
  language: resumeOutputLanguageSchema.optional().default('en'),
  transcript: z.array(z.object({
    role: z.enum(['user', 'model']),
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

const REPORT_GENERATION_TIMEOUT_MS = 10_000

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

function logReportGenerationFailure(error: unknown) {
  if (error instanceof SyntaxError) {
    console.error('Interview report JSON parse failed')
    return
  }
  const message = error instanceof Error ? error.message : 'Unknown error'
  console.error('Interview report generation failed:', message)
}

function fallbackReport(transcriptLength: number): InterviewReport {
  return {
    summary: transcriptLength < 2
      ? 'The interview ended before enough conversation was captured to score deeply. Try another full session for a richer report.'
      : 'We reviewed your practice interview and prepared starter coaching notes. Re-run if this summary feels incomplete.',
    topicsDiscussed: ['Introduction and role fit'],
    strengths: ['Showed up and completed a live practice session'],
    gaps: ['Transcript was limited — key themes may be missing from this report'],
    improvements: [
      'Aim for fuller STAR examples (Situation, Task, Action, Result)',
      'Practice quantifying impact with numbers where possible',
      'Complete a full-length session so coaching can be more specific',
    ],
    overallScore: transcriptLength < 2 ? 40 : 60,
  }
}

export async function POST(request: Request) {
  try {
    await requireClerkUserId()
    const raw = await request.json()
    const parsed = reportRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const { sessionId, jobTitle, company, difficulty, language, transcript } = parsed.data
    const supabase = await createSupabaseServerClient()

    const prompt = buildInterviewReportPrompt({
      jobTitle: jobTitle || 'Candidate',
      company: company || 'Company',
      difficulty,
      languageName: LANGUAGE_NAMES[language],
      transcript,
    })

    let report: InterviewReport
    try {
      const result = await withTimeout(
        generateWithFallback({
          prompt,
          maxTokens: 4096,
        }),
        REPORT_GENERATION_TIMEOUT_MS,
        'Interview report generation',
      )
      report = JSON.parse(cleanAIResponse(result.text)) as InterviewReport
      if (!report.summary || !Array.isArray(report.strengths)) {
        throw new Error('Invalid report shape')
      }
      if (typeof report.overallScore !== 'number') report.overallScore = 65
      report.overallScore = Math.max(0, Math.min(100, Math.round(report.overallScore)))
      report.topicsDiscussed = report.topicsDiscussed || []
      report.gaps = report.gaps || []
      report.improvements = report.improvements || []
    } catch (error) {
      logReportGenerationFailure(error)
      report = fallbackReport(transcript.length)
    }

    await supabase
      .from('interview_sessions')
      .update({
        transcript,
        feedback: report,
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', sessionId)

    return NextResponse.json({ report })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to generate report'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'REPORT_FAILED', message),
      { status },
    )
  }
}
