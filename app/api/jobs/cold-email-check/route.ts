import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { ageFromMetadata } from '@/lib/jobs/eligibility'
import { reviewColdEmail } from '@/lib/jobs/cold-email-check'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  company: z.string().trim().min(1).max(120),
  subject: z.string().trim().max(200).optional().default(''),
  body: z.string().trim().max(8000).optional().default(''),
  interests: z.string().trim().max(240).optional(),
  resumeAttached: z.boolean().optional().default(false),
})

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const raw = await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)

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
