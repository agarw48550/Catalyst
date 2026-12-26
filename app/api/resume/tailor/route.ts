import { after, NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { aiBusyResponse, isAiBusyError } from '@/lib/api/ai-busy'
import { apiErrorBody } from '@/lib/api/error-codes'
import { parseJsonBody } from '@/lib/api/parse-json-body'
import { RESUME_TAILOR_SYNC_DEADLINE_MS } from '@/lib/resume/run-text-ai'
import { runTailorPipeline } from '@/lib/resume/run-tailor'
import { createTailorJob, processTailorJob } from '@/lib/resume/ai-jobs'
import { resumeTailorSchema, RESUME_INPUT_MAX_CHARS } from '@/lib/validations'
import { looksLikeJobDescription, looksLikeResume } from '@/lib/resume/looks-like-resume'
import { userAgeFromClerkUser } from '@/lib/jobs/user-age'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

/**
 * Allow `after()` background work to finish a free-model tailor (~2–3 min).
 * Sync fallback uses RESUME_TAILOR_SYNC_DEADLINE_MS (~140s) under TAILOR_TIMEOUT_MS (~155s).
 * vercel.json does not override function duration; this export sets the Vercel limit.
 */
export const maxDuration = 300

function pipelineFailureResponse(code: string, message: string) {
  if (code === 'AI_BUSY') return aiBusyResponse()
  if (code === 'OFF_TOPIC') {
    return NextResponse.json(apiErrorBody('OFF_TOPIC', message), { status: 422 })
  }
  if (code === 'AI_INVALID_FORMAT') {
    return NextResponse.json(apiErrorBody('AI_INVALID_FORMAT', message), { status: 502 })
  }
  return NextResponse.json(apiErrorBody('TAILOR_FAILED', message), { status: 500 })
}

async function runSyncTailor(opts: {
  resumeText: string
  jobTitle: string
  company: string
  jobDescription: string
  resumeLanguage: string
  age: number | null
  pageImages?: Parameters<typeof runTailorPipeline>[0]['pageImages']
}) {
  const deadlineAt = Date.now() + RESUME_TAILOR_SYNC_DEADLINE_MS
  const pipeline = await runTailorPipeline({ ...opts, deadlineAt })
  if (!pipeline.ok) return pipelineFailureResponse(pipeline.code, pipeline.message)
  return NextResponse.json(pipeline.result, {
    headers: {
      'X-AI-Model': pipeline.model,
      'X-AI-Fallback': 'false',
      'X-AI-Mode': 'sync',
    },
  })
}

export async function POST(request: Request) {
  try {
    const { createSupabaseServerClient, requireClerkUserId } = await import('@/lib/supabase-clerk')
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `resume:tailor:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many tailor requests. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }
    const body = await parseJsonBody(request)
    if (!body.ok) return body.response
    const raw = body.value as { resumeText?: unknown; sync?: unknown }
    if (typeof raw?.resumeText === 'string' && raw.resumeText.length > RESUME_INPUT_MAX_CHARS) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Resume text must be 20,000 characters or fewer.'),
        { status: 400 },
      )
    }
    const forceSync = raw?.sync === true
    const parsed = resumeTailorSchema.safeParse(raw)
    if (!parsed.success) {
      const consentIssue = parsed.error.issues.find((issue) =>
        issue.path.includes('consentToAiRewrite') || issue.path.includes('acknowledgeAiMistakes'),
      )
      if (consentIssue) {
        return NextResponse.json(
          apiErrorBody('REWRITE_CONSENT_REQUIRED', 'Confirm that you understand the AI can make mistakes before asking it to improve the resume.'),
          { status: 400 },
        )
      }
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Paste a resume and a job description before tailoring.'),
        { status: 400 },
      )
    }

    const { resumeText, jobTitle, company, jobDescription, resumeLanguage, applicationId, pageImages } = parsed.data
    if (!looksLikeResume(resumeText)) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'That text does not look like a resume. Paste your resume and try again.'),
        { status: 400 },
      )
    }

    let resolvedJobTitle = jobTitle
    let resolvedCompany = company
    let resolvedJobDescription = jobDescription || ''

    if (applicationId) {
      const supabase = await createSupabaseServerClient()
      const { data: app, error: appError } = await supabase
        .from('job_applications')
        .select('job_title, company, job_description')
        .eq('id', applicationId)
        .eq('user_id', userId)
        .single()

      if (appError || !app) {
        return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
      }

      resolvedJobTitle = app.job_title
      resolvedCompany = app.company
      resolvedJobDescription = app.job_description
    }

    if (!resolvedJobDescription || !looksLikeJobDescription(resolvedJobDescription)) {
      return NextResponse.json(apiErrorBody('JOB_DESCRIPTION_REQUIRED', 'Paste a real job description and try again.'), { status: 400 })
    }

    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = userAgeFromClerkUser(user)

    const pipelineInput = {
      resumeText,
      jobTitle: resolvedJobTitle,
      company: resolvedCompany,
      jobDescription: resolvedJobDescription,
      resumeLanguage,
      age,
      pageImages,
    }

    if (!forceSync) {
      const created = await createTailorJob({
        userId,
        applicationId: applicationId || null,
        input: pipelineInput,
      })

      if ('job' in created) {
        const jobId = created.job.id
        after(() => {
          void processTailorJob(jobId)
        })
        return NextResponse.json(
          { jobId, status: 'pending' },
          {
            status: 202,
            headers: {
              'X-AI-Mode': 'async',
              'Cache-Control': 'no-store',
            },
          },
        )
      }
      // Table missing / admin unavailable → sync fallback below.
    }

    return await runSyncTailor(pipelineInput)
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    if (isAiBusyError(error)) return aiBusyResponse()
    const message = error instanceof Error ? error.message : 'Failed to tailor resume'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'TAILOR_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not tailor this resume. Try again in a moment.',
      ),
      { status }
    )
  }
}
