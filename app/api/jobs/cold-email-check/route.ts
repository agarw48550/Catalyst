import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { reviewColdEmail } from '@/lib/jobs/cold-email-check'
import { parseColdEmailCheckBody } from '@/lib/jobs/cold-email-check-input'
import { requireClerkUserId } from '@/lib/supabase-clerk'

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const raw = await request.json().catch(() => null)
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
    const message = error instanceof Error ? error.message : 'Could not check email'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'JOB_ADVICE_FAILED', message),
      { status }
    )
  }
}
