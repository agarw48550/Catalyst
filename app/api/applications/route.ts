import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { jobApplicationCreateSchema } from '@/lib/validations'
import { savedJobCutoff } from '@/lib/jobs/saved-jobs'
import { clerkClient } from '@clerk/nextjs/server'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { parseJsonBody } from '@/lib/api/parse-json-body'
import { isMissingColumnError, missingColumnName } from '@/lib/jobs/missing-column'

const FULL_SELECT =
  'id, job_title, company, job_description, language, research_status, created_at, updated_at, resume_text, listing_kind, source_url, tracker_status, follow_up_at, follow_up_note'
const TRACKER_FALLBACK_SELECT =
  'id, job_title, company, job_description, language, research_status, created_at, updated_at, resume_text, listing_kind, source_url'
const BASE_SELECT = 'id, job_title, company, job_description, language, research_status, created_at, updated_at, resume_text'

function saveFailed() {
  return NextResponse.json(
    apiErrorBody('SAVE_FAILED', 'Could not save this job right now. Please try again.'),
    { status: 500 }
  )
}

function loadFailed() {
  return NextResponse.json(
    apiErrorBody('LOAD_FAILED', 'Could not load saved jobs right now. Please try again.'),
    { status: 503 }
  )
}

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const cutoff = savedJobCutoff().toISOString()

    let query = supabase
      .from('job_applications')
      .select(FULL_SELECT)
      .eq('user_id', userId)
      .gte('updated_at', cutoff)
      .order('updated_at', { ascending: false })

    let { data, error } = await query

    if (error && isMissingColumnError(error)) {
      console.warn('[applications] missing column on list; retrying without optional fields', {
        column: missingColumnName(error),
        code: error.code,
      })
      const missing = missingColumnName(error) || ''
      const useTrackerFallback = /tracker_status|follow_up_at|follow_up_note/.test(missing)
      const retry = useTrackerFallback
        ? await supabase
            .from('job_applications')
            .select(TRACKER_FALLBACK_SELECT)
            .eq('user_id', userId)
            .gte('updated_at', cutoff)
            .order('updated_at', { ascending: false })
        : await supabase
            .from('job_applications')
            .select(BASE_SELECT)
            .eq('user_id', userId)
            .gte('updated_at', cutoff)
            .order('updated_at', { ascending: false })
      data = (retry.data ?? []).map((row) => {
        const base = row as unknown as Record<string, unknown>
        return {
          ...base,
          listing_kind: (base.listing_kind as string | null | undefined) ?? null,
          source_url: (base.source_url as string | null | undefined) ?? null,
          tracker_status: (base.tracker_status as string | undefined) ?? 'saved',
          follow_up_at: (base.follow_up_at as string | null | undefined) ?? null,
          follow_up_note: (base.follow_up_note as string | null | undefined) ?? null,
        }
      }) as typeof data
      error = retry.error
      if (error && isMissingColumnError(error)) {
        const baseRetry = await supabase
          .from('job_applications')
          .select(BASE_SELECT)
          .eq('user_id', userId)
          .gte('updated_at', cutoff)
          .order('updated_at', { ascending: false })
        data = (baseRetry.data ?? []).map((row) => ({
          ...(row as unknown as Record<string, unknown>),
          listing_kind: null,
          source_url: null,
          tracker_status: 'saved',
          follow_up_at: null,
          follow_up_note: null,
        })) as typeof data
        error = baseRetry.error
      }
    }

    if (error) {
      console.error('[applications] list failed', error.code, error.message)
      // Transient session / schema races should not hard-fail the dashboard.
      return NextResponse.json({ applications: [] })
    }

    return NextResponse.json({ applications: data ?? [] })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to fetch applications'
    const status = message === 'Unauthorized' ? 401 : 503
    if (status === 401) {
      return NextResponse.json(apiErrorBody('UNAUTHORIZED', 'Please sign in and try again.'), { status })
    }
    console.error('[applications] list crashed', message)
    return loadFailed()
  }
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const body = await parseJsonBody(request)
    if (!body.ok) return body.response
    const parsed = jobApplicationCreateSchema.safeParse(body.value)

    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const { jobTitle, company, jobDescription, resumeText, language, sourceUrl, listingKind } = parsed.data
    const kind = listingKind || 'internship'
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok || !canUseListingKind(age, kind)) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          !eligibility.ok && eligibility.reason === 'too_young'
            ? 'You need to be at least 12 to save a job or internship.'
            : !eligibility.ok
              ? 'Add your age before saving a job or internship.'
              : 'You need to be at least 12 to save a job or internship.'
        ),
        { status: 403 }
      )
    }
    const supabase = await createSupabaseServerClient()

    const payload = {
      user_id: userId,
      job_title: jobTitle,
      company,
      job_description: jobDescription,
      resume_text: resumeText || '',
      language,
      research_status: 'pending' as const,
      source_url: sourceUrl || null,
      listing_kind: listingKind || null,
    }

    let { data, error } = await supabase
      .from('job_applications')
      .insert(payload)
      .select(FULL_SELECT)
      .single()

    if (error && isMissingColumnError(error)) {
      console.warn('[applications] missing column on save; retrying without optional fields', {
        column: missingColumnName(error),
        code: error.code,
      })
      const { source_url: _source, listing_kind: _kind, ...basePayload } = payload
      const retry = await supabase
        .from('job_applications')
        .insert(basePayload)
        .select(BASE_SELECT)
        .single()
      data = retry.data
        ? ({
            ...retry.data,
            listing_kind: null,
            source_url: null,
            tracker_status: 'saved',
            follow_up_at: null,
            follow_up_note: null,
          } as typeof data)
        : null
      error = retry.error
    }

    if (error || !data) {
      console.error('[applications] save failed', error?.code, error?.message)
      return saveFailed()
    }

    return NextResponse.json({ application: data }, { status: 201 })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to create application'
    const status = message === 'Unauthorized' ? 401 : 500
    if (status === 401) {
      return NextResponse.json(apiErrorBody('UNAUTHORIZED', 'Please sign in and try again.'), { status })
    }
    console.error('[applications] save crashed', message)
    return saveFailed()
  }
}
