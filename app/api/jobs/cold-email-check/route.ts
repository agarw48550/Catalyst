import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { reviewColdEmail } from '@/lib/jobs/cold-email-check'
import { parseColdEmailCheckBody } from '@/lib/jobs/cold-email-check-input'
import { requireClerkUserId } from '@/lib/supabase-clerk'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { logAndRespond } from '@/lib/api/route-errors'

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `cold-email-check:${userId}`,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many email checks. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 30) },
      )
    }

    const raw = await request.json().catch(() => null)
    if (raw === null) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid JSON body.'), { status: 400 })
    }
    const parsed = parseColdEmailCheckBody(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok || age == null) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', eligibility.ok ? 'Age required' : eligibility.reason),
        { status: 403 }
      )
    }

    const suggestions = await reviewColdEmail({
      company: parsed.data.company,
      subject: parsed.data.subject,
      body: parsed.data.body,
      interests: parsed.data.interests,
      resumeAttached: parsed.data.resumeAttached,
      age,
    })

    return NextResponse.json({ suggestions })
  } catch (error: unknown) {
    return logAndRespond(error, { code: 'JOB_ADVICE_FAILED', fallback: 'Could not check that email.' })
  }
}
