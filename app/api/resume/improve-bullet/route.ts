import { NextResponse } from 'next/server'
import { z } from 'zod'
import { aiBusyResponse, isAiBusyError } from '@/lib/api/ai-busy'
import { apiErrorBody } from '@/lib/api/error-codes'
import { parseJsonBody } from '@/lib/api/parse-json-body'
import { extractLastJsonObject } from '@/lib/ai/extract-json'
import { generateWithFallback } from '@/lib/ai/gemini'
import { stripInventedResumeFacts } from '@/lib/resume/truth-guard'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  mode: z.enum(['improve', 'suggest']),
  text: z.string().max(2000).optional(),
  section: z.string().max(80).optional(),
  context: z.string().max(4000).optional(),
})

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `resume:improve-bullet:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many bullet requests. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }
    const body = await parseJsonBody(request)
    if (!body.ok) return body.response
    const parsed = bodySchema.safeParse(body.value)
    if (!parsed.success) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid bullet request'), { status: 400 })
    }

    const { mode, text, section, context } = parsed.data
    // Age must come from the signed-in profile, not the client body.
    const { clerkClient } = await import('@clerk/nextjs/server')
    const { userAgeFromClerkUser } = await import('@/lib/jobs/user-age')
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = userAgeFromClerkUser(user)
    const ageHint =
      age != null && age < 18
        ? 'Write for a teen / secondary-school applicant. Prefer school clubs, CCA, volunteering.'
        : age != null && age <= 24
          ? 'Write for a recent graduate or early-career applicant. Prefer internships, campus projects, part-time work.'
          : 'Write for an early-career professional. Do not invent employers or metrics.'

    const source = [context || '', text || ''].filter(Boolean).join('\n')
    const prompt =
      mode === 'improve'
        ? `Improve this resume bullet. Rephrase only. Never invent employers, tools, dates, metrics, or projects not already in the CONTEXT or BULLET. Return ONLY JSON {"suggestion":"..."}.
AGE GUIDANCE: ${ageHint}
SECTION: ${section || 'experience'}
CONTEXT: ${context || ''}
BULLET:
${text || ''}`
        : `Suggest 3 truthful resume bullets for this section. Use only facts from CONTEXT/SEED. Never invent employers, tools, dates, metrics, or projects. Return ONLY JSON {"suggestions":["...","...","..."]}.
AGE GUIDANCE: ${ageHint}
SECTION: ${section || 'experience'}
CONTEXT: ${context || ''}
SEED:
${text || ''}`

    const result = await generateWithFallback({
      prompt,
      temperature: 0.3,
      maxTokens: 1024,
      timeoutMs: 12_000,
      expectJson: true,
    })
    const json = extractLastJsonObject(result.text) as {
      suggestion?: string
      suggestions?: string[]
    }
    if (mode === 'improve' && typeof json.suggestion !== 'string') {
      return NextResponse.json(
        apiErrorBody('AI_INVALID_FORMAT', 'The rewrite did not come back in a usable format. Try again.'),
        { status: 502 },
      )
    }
    if (mode === 'suggest' && !Array.isArray(json.suggestions)) {
      return NextResponse.json(
        apiErrorBody('AI_INVALID_FORMAT', 'Suggestions did not come back in a usable format. Try again.'),
        { status: 502 },
      )
    }
    if (mode === 'improve' && typeof json.suggestion === 'string') {
      json.suggestion = stripInventedResumeFacts(source, json.suggestion).trim() || json.suggestion
    }
    if (mode === 'suggest' && Array.isArray(json.suggestions)) {
      json.suggestions = json.suggestions
        .map((item) => (typeof item === 'string' ? stripInventedResumeFacts(source, item).trim() || item : ''))
        .filter(Boolean)
        .slice(0, 3)
    }
    return NextResponse.json(json, { headers: { 'X-AI-Model': result.model } })
  } catch (error: unknown) {
    if (isAiBusyError(error)) return aiBusyResponse()
    const message = error instanceof Error ? error.message : 'Failed to improve bullet'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(
        status === 401 ? 'UNAUTHORIZED' : 'REVIEW_FAILED',
        status === 401 ? 'Please sign in again.' : 'Could not improve that bullet. Try again in a moment.',
      ),
      { status },
    )
  }
}
