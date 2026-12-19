import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import { ageFromMetadata, eligibilityForAge, parseAge } from '@/lib/jobs/eligibility'
import { requireClerkUserId } from '@/lib/supabase-clerk'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    return NextResponse.json({ age, eligibility: eligibilityForAge(age) })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load profile'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', message), { status })
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await request.json()
    const age = parseAge(body?.age)
    if (age == null) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Enter a valid age.'), { status: 400 })
    }

    const client = await clerkClient()
    await client.users.updateUserMetadata(userId, {
      publicMetadata: { age },
    })

    return NextResponse.json({ age, eligibility: eligibilityForAge(age) })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not save age'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', message), { status })
  }
}
