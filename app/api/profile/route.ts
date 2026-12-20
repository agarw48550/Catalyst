import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { apiErrorBody } from '@/lib/api/error-codes'
import {
  ageFromDateOfBirth,
  ageFromMetadata,
  dateOfBirthFromMetadata,
  eligibilityForAge,
  parseAge,
} from '@/lib/jobs/eligibility'
import { requireClerkUserId } from '@/lib/supabase-clerk'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    const dateOfBirth = dateOfBirthFromMetadata(user.publicMetadata)
    return NextResponse.json({
      age,
      dateOfBirth,
      eligibility: eligibilityForAge(age),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load profile'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', message), { status })
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await request.json().catch(() => null)
    const dobRaw = typeof body?.dateOfBirth === 'string' ? body.dateOfBirth.trim() : ''
    const fromDob = dobRaw ? ageFromDateOfBirth(dobRaw) : null
    const age = fromDob ?? parseAge(body?.age)

    if (age == null) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Enter a valid age or date of birth.'),
        { status: 400 }
      )
    }

    const client = await clerkClient()
    const existing = await client.users.getUser(userId)
    const nextMetadata: Record<string, unknown> = {
      ...(existing.publicMetadata || {}),
      age,
    }
    if (fromDob != null && dobRaw) {
      nextMetadata.dateOfBirth = dobRaw
    } else if (body?.dateOfBirth === null || body?.clearDateOfBirth === true) {
      delete nextMetadata.dateOfBirth
    }

    await client.users.updateUserMetadata(userId, {
      publicMetadata: nextMetadata,
    })

    return NextResponse.json({
      age,
      dateOfBirth: typeof nextMetadata.dateOfBirth === 'string' ? nextMetadata.dateOfBirth : null,
      eligibility: eligibilityForAge(age),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not save age'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'INVALID_INPUT', message), { status })
  }
}
