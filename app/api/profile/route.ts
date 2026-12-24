import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import {
  ageFromDateOfBirth,
  eligibilityForAge,
  parseAge,
} from '@/lib/jobs/eligibility'
import { userAgeFromClerkUser, userDobFromClerkUser } from '@/lib/jobs/user-age'
import { requireClerkUserId } from '@/lib/supabase-clerk'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = userAgeFromClerkUser(user)
    const dateOfBirth = userDobFromClerkUser(user)
    return NextResponse.json({
      age,
      dateOfBirth,
      eligibility: eligibilityForAge(age),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load profile'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', status === 401 ? 'Please sign in again.' : 'Could not load profile.'),
      { status },
    )
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await request.json().catch(() => null)
    const dobRaw = typeof body?.dateOfBirth === 'string' ? body.dateOfBirth.trim() : ''
    const fromDob = dobRaw ? ageFromDateOfBirth(dobRaw) : null
    const requestedAge = fromDob ?? parseAge(body?.age)

    if (requestedAge == null) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Enter a valid age or date of birth.'),
        { status: 400 }
      )
    }

    const client = await clerkClient()
    const existing = await client.users.getUser(userId)
    const previousAge = userAgeFromClerkUser(existing)

    // Once an age is set, do not allow lowering it via a bare integer (minors gaming rules).
    // Lowering is only allowed when a DOB is supplied that computes that age.
    if (previousAge != null && requestedAge < previousAge && fromDob == null) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          'To lower your age, enter your date of birth so we can confirm it.',
        ),
        { status: 400 },
      )
    }

    const nextPublic: Record<string, unknown> = {
      ...(existing.publicMetadata || {}),
      age: requestedAge,
      // Clerk merges metadata — set null so a legacy public DOB is cleared.
      dateOfBirth: null,
    }

    const nextPrivate: Record<string, unknown> = {
      ...(existing.privateMetadata || {}),
    }
    if (fromDob != null && dobRaw) {
      nextPrivate.dateOfBirth = dobRaw
    } else if (body?.dateOfBirth === null || body?.clearDateOfBirth === true) {
      // Clerk merges metadata — delete is a no-op; null clears the stored DOB.
      nextPrivate.dateOfBirth = null
      nextPrivate.age = requestedAge
    }

    await client.users.updateUserMetadata(userId, {
      publicMetadata: nextPublic,
      privateMetadata: nextPrivate,
    })

    return NextResponse.json({
      age: requestedAge,
      dateOfBirth: typeof nextPrivate.dateOfBirth === 'string' ? nextPrivate.dateOfBirth : null,
      eligibility: eligibilityForAge(requestedAge),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not save age'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', status === 401 ? 'Please sign in again.' : 'Could not save age.'),
      { status },
    )
  }
}
