import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond } from '@/lib/api/route-errors'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { isMissingColumnError } from '@/lib/jobs/missing-column'
import { isOnboardingDone } from '@/lib/onboarding/goals'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { onboardingGoalSchema } from '@/lib/validations'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'

const patchSchema = z.object({
  goal: onboardingGoalSchema.optional(),
  field: z.string().trim().max(120).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  complete: z.boolean().optional(),
  skip: z.boolean().optional(),
  /** Reset so the user can redo onboarding from settings. */
  reset: z.boolean().optional(),
})

function mapRow(row: Record<string, unknown> | null) {
  if (!row) {
    return {
      completed: false,
      skipped: false,
      done: false,
      goal: null as string | null,
      field: null as string | null,
      location: null as string | null,
      completedAt: null as string | null,
      skippedAt: null as string | null,
    }
  }
  return {
    completed: Boolean(row.completed_at),
    skipped: Boolean(row.skipped_at),
    done: isOnboardingDone({
      completed_at: row.completed_at as string | null,
      skipped_at: row.skipped_at as string | null,
    }),
    goal: (row.goal as string) || null,
    field: (row.field as string) || null,
    location: (row.location as string) || null,
    completedAt: (row.completed_at as string) || null,
    skippedAt: (row.skipped_at as string) || null,
  }
}

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('user_onboarding')
      .select('goal, field, location, completed_at, skipped_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      if (isMissingColumnError(error) || /relation.*does not exist/i.test(error.message || '')) {
        return NextResponse.json({ onboarding: mapRow(null) })
      }
      return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load onboarding.' })
    }

    return NextResponse.json({ onboarding: mapRow(data as Record<string, unknown> | null) })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load onboarding.' })
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `onboarding:patch:${userId}`,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many onboarding updates. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 30) },
      )
    }
    const raw = await request.json().catch(() => null)
    const parsed = patchSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const supabase = await createSupabaseServerClient()
    const now = new Date().toISOString()

    if (parsed.data.reset) {
      const { error } = await supabase.from('user_onboarding').upsert(
        {
          user_id: userId,
          completed_at: null,
          skipped_at: null,
          goal: null,
          field: null,
          location: null,
          updated_at: now,
        },
        { onConflict: 'user_id' },
      )
      if (error) {
        if (/relation.*does not exist/i.test(error.message || '')) {
          return NextResponse.json(
            apiErrorBody('SAVE_FAILED', 'Onboarding table is not applied yet.'),
            { status: 503 },
          )
        }
        return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not reset onboarding.' })
      }
      return NextResponse.json({ onboarding: mapRow(null) })
    }

    const row = {
      user_id: userId,
      updated_at: now,
      ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
      ...(parsed.data.field !== undefined ? { field: parsed.data.field } : {}),
      ...(parsed.data.location !== undefined ? { location: parsed.data.location } : {}),
      ...(parsed.data.complete ? { completed_at: now, skipped_at: null } : {}),
      ...(parsed.data.skip ? { skipped_at: now } : {}),
    }

    const { data, error } = await supabase
      .from('user_onboarding')
      .upsert(row, { onConflict: 'user_id' })
      .select('goal, field, location, completed_at, skipped_at, updated_at')
      .maybeSingle()

    if (error) {
      if (/relation.*does not exist/i.test(error.message || '')) {
        return NextResponse.json(
          apiErrorBody('SAVE_FAILED', 'Onboarding table is not applied yet.'),
          { status: 503 },
        )
      }
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save onboarding.' })
    }

    return NextResponse.json({ onboarding: mapRow(data as Record<string, unknown> | null) })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save onboarding.' })
  }
}
