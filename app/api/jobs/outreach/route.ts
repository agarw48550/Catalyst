import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { jobPollSchema } from '@/lib/jobs/poll'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { findOutreachCompanies } from '@/lib/jobs/outreach-companies'
import { apiErrorBody } from '@/lib/api/error-codes'
import { requireClerkUserId } from '@/lib/supabase-clerk'

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()

    const raw = await request.json().catch(() => null)
    const parsed = jobPollSchema.safeParse(raw)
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
    if (!canUseListingKind(eligibility, parsed.data.kind)) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'This search kind is not available for your age.'),
        { status: 403 }
      )
    }

    const companies = await findOutreachCompanies(parsed.data, {
      age,
      interests: parsed.data.skills || parsed.data.field,
    })

    return NextResponse.json({
      mode: 'reach_out',
      companies,
      age,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Outreach search failed'
    console.error('outreach search failed:', message)
    return NextResponse.json(apiErrorBody('JOB_MATCH_FAILED', message), { status: 500 })
  }
}
