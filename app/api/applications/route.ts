import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { jobApplicationCreateSchema } from '@/lib/validations'
import { savedJobCutoff } from '@/lib/jobs/saved-jobs'
import { clerkClient } from '@clerk/nextjs/server'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const cutoff = savedJobCutoff().toISOString()

    const { data, error } = await supabase
      .from('job_applications')
      .select('id, job_title, company, language, research_status, created_at, updated_at, resume_text, listing_kind, source_url')
      .eq('user_id', userId)
      .gte('updated_at', cutoff)
      .order('updated_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ applications: data ?? [] })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to fetch applications'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const raw = await request.json()
    const parsed = jobApplicationCreateSchema.safeParse(raw)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input' },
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
        { error: !eligibility.ok && eligibility.reason === 'too_young'
          ? 'You need to be at least 12 to save a job or internship.'
          : !eligibility.ok
            ? 'Add your age before saving a job or internship.'
            : 'You need to be at least 12 to save a job or internship.' },
        { status: 403 }
      )
    }
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
      .from('job_applications')
      .insert({
        user_id: userId,
        job_title: jobTitle,
        company,
        job_description: jobDescription,
        resume_text: resumeText || '',
        language,
        research_status: 'pending',
        source_url: sourceUrl || null,
        listing_kind: listingKind || null,
      })
      .select('id, job_title, company, language, research_status, created_at, updated_at, resume_text, listing_kind, source_url')
      .single()

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Failed to create application' }, { status: 500 })
    }

    return NextResponse.json({ application: data }, { status: 201 })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to create application'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
