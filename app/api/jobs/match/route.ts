import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { callOpenRouter, cleanAIResponse, JOBS_LIGHTNING_MODEL } from '@/lib/ai/openrouter'
import { gatherJobCandidates } from '@/lib/jobs/aggregate'
import { jobMatchResultSchema, keepKnownMatches, normalizeUrl } from '@/lib/jobs/match-schema'
import { jobPollSchema } from '@/lib/jobs/poll'
import { LANGUAGE_NAMES } from '@/lib/i18n/languages'
import { requireClerkUserId } from '@/lib/supabase-clerk'
import { clerkClient } from '@clerk/nextjs/server'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

const hits = new Map<string, { count: number; resetAt: number }>()

function rateLimited(key: string) {
  const now = Date.now()
  const current = hits.get(key)
  if (!current || current.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + 60_000 })
    return false
  }
  current.count += 1
  return current.count > 8
}

export async function POST(request: Request) {
  try {
    await requireClerkUserId()
    const ip = request.headers.get('x-forwarded-for') || 'local'
    if (rateLimited(ip)) {
      return NextResponse.json(apiErrorBody('JOB_MATCH_FAILED', 'Too many job searches. Wait a minute and try again.'), { status: 429 })
    }

    const parsed = jobPollSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid poll'), { status: 400 })
    }

    const poll = parsed.data
    const userId = await requireClerkUserId()
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', eligibility.reason === 'too_young' ? 'You need to be at least 12 to look for jobs or internships.' : 'Add your age before searching for jobs or internships.'),
        { status: 403 }
      )
    }
    if (!canUseListingKind(age, poll.kind)) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'You need to be at least 12 to look for jobs or internships.'), { status: 403 })
    }

    const candidates = await gatherJobCandidates(poll)
    if (candidates.length === 0) {
      return NextResponse.json({ matches: [], candidates: 0 })
    }

    const languageName = LANGUAGE_NAMES[poll.language]
    const prompt = `You match students to real jobs and internships.
Use ONLY the candidate listings below. Do not invent jobs, companies, or URLs.
Pick the best matches for this poll and explain why in easy language.
Give numbered steps to apply.

POLL:
${JSON.stringify(poll)}

CANDIDATES:
${JSON.stringify(candidates.slice(0, 20))}

Write whySuggested, details, and steps in ${languageName}.
Return ONLY JSON:
{ "matches": [{ "url": "https://...", "title": "", "company": "", "location": "", "jobType": "", "source": "", "details": "", "whySuggested": "", "steps": ["step"] }] }`

    const result = await callOpenRouter({
      prompt,
      model: JOBS_LIGHTNING_MODEL,
      maxTokens: 4096,
    })
    const json = JSON.parse(cleanAIResponse(result.text))
    const validation = jobMatchResultSchema.safeParse(json)
    if (!validation.success) {
      return NextResponse.json(apiErrorBody('AI_INVALID_FORMAT', 'AI response did not match the job match format.'), { status: 500 })
    }

    const allowed = new Set(candidates.map((candidate) => normalizeUrl(candidate.url)))
    const matches = keepKnownMatches(validation.data.matches, allowed)
    return NextResponse.json({ matches, candidates: candidates.length, model: result.model })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Job match failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'JOB_MATCH_FAILED', message), { status })
  }
}
