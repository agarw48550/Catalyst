import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { companyKeyFromName } from '@/lib/jobs/cold-email'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { optionalHttpUrlSchema } from '@/lib/security/http-url'
import { logAndRespond } from '@/lib/api/route-errors'
import {
  defaultFollowUpAt,
  outreachStatusSuggestsFollowUp,
  type OutreachTrackerStatus,
} from '@/lib/tracker/status'
import { outreachTrackerStatusSchema } from '@/lib/validations'
import { isMissingColumnError } from '@/lib/jobs/missing-column'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'

const upsertSchema = z.object({
  company: z.string().trim().min(1).max(120),
  companyKey: z.string().trim().min(1).max(80).optional(),
  // Optional without defaults — omitted fields must not overwrite existing draft text.
  toAddress: z.string().trim().max(200).optional(),
  subject: z.string().trim().max(200).optional(),
  body: z.string().trim().max(8000).optional(),
  contactPage: optionalHttpUrlSchema,
  interests: z.string().trim().max(240).nullable().optional(),
  evidenceUrl: optionalHttpUrlSchema,
  resumeApplicationId: z.string().uuid().nullable().optional(),
  resumeAttached: z.boolean().optional(),
  outreachStatus: outreachTrackerStatusSchema.optional(),
  followUpAt: z.string().datetime().nullable().optional(),
  followUpNote: z.string().trim().max(400).nullable().optional(),
  suggestFollowUp: z.boolean().optional(),
})

const SELECT_FULL =
  'id, company_key, company, to_address, subject, body, contact_page, interests, evidence_url, resume_application_id, resume_attached, outreach_status, follow_up_at, follow_up_note, sent_at, updated_at, created_at'
const SELECT_BASE =
  'id, company_key, company, to_address, subject, body, contact_page, interests, evidence_url, resume_application_id, resume_attached, updated_at, created_at'

function mapRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    companyKey: row.company_key,
    company: row.company,
    toAddress: row.to_address ?? '',
    subject: row.subject ?? '',
    body: row.body ?? '',
    contactPage: row.contact_page ?? null,
    interests: row.interests ?? null,
    evidenceUrl: row.evidence_url ?? null,
    resumeApplicationId: row.resume_application_id ?? null,
    resumeAttached: Boolean(row.resume_attached),
    outreachStatus: (row.outreach_status as string) || 'draft',
    followUpAt: row.follow_up_at ?? null,
    followUpNote: row.follow_up_note ?? null,
    sentAt: row.sent_at ?? null,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}

export async function GET(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const supabase = await createSupabaseServerClient()
    const url = new URL(request.url)
    const companyKey = url.searchParams.get('companyKey')?.trim()

    let query = supabase
      .from('cold_email_drafts')
      .select(SELECT_FULL)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (companyKey) query = query.eq('company_key', companyKey).limit(1)

    let { data, error } = await query
    if (error && isMissingColumnError(error)) {
      let fallback = supabase
        .from('cold_email_drafts')
        .select(SELECT_BASE)
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
      if (companyKey) fallback = fallback.eq('company_key', companyKey).limit(1)
      const retry = await fallback
      data = (retry.data || null) as typeof data
      error = retry.error
    }

    if (error) {
      console.error('[cold-email-drafts] list failed', error.code, error.message)
      return NextResponse.json({ drafts: [] })
    }

    const drafts = (data || []).map((row) => mapRow(row as Record<string, unknown>))
    if (companyKey) {
      return NextResponse.json({ draft: drafts[0] || null })
    }
    return NextResponse.json({ drafts })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load drafts.' })
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `cold-email-drafts:put:${userId}`,
      limit: 60,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many draft saves. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 60) },
      )
    }

    const raw = await request.json().catch(() => null)
    const parsed = upsertSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const companyKey = parsed.data.companyKey || companyKeyFromName(parsed.data.company)
    const supabase = await createSupabaseServerClient()
    const outreachStatus = parsed.data.outreachStatus
    let followUpAt = parsed.data.followUpAt
    let sentAt: string | undefined

    // Status-only / metadata patches must not invent a draft with a null subject.
    const hasDraftContent =
      parsed.data.subject !== undefined ||
      parsed.data.body !== undefined ||
      parsed.data.toAddress !== undefined ||
      parsed.data.contactPage !== undefined ||
      parsed.data.evidenceUrl !== undefined

    const { data: existingDraft } = await supabase
      .from('cold_email_drafts')
      .select('id, follow_up_at')
      .eq('user_id', userId)
      .eq('company_key', companyKey)
      .maybeSingle()

    if (!hasDraftContent && !existingDraft) {
      return NextResponse.json(
        apiErrorBody('APPLICATION_NOT_FOUND', 'No draft found for that company.'),
        { status: 404 },
      )
    }

    if (
      outreachStatus &&
      outreachStatusSuggestsFollowUp(outreachStatus as OutreachTrackerStatus) &&
      parsed.data.suggestFollowUp !== false &&
      followUpAt === undefined
    ) {
      if (!existingDraft?.follow_up_at) followUpAt = defaultFollowUpAt()
      sentAt = new Date().toISOString()
    }

    // Partial upsert: only write columns the client actually sent (plus identity keys).
    // Typed loosely for Supabase upsert overloads; required identity fields always set.
    const row = {
      user_id: userId,
      company_key: companyKey,
      company: parsed.data.company,
      updated_at: new Date().toISOString(),
      ...(parsed.data.toAddress !== undefined ? { to_address: parsed.data.toAddress } : {}),
      ...(parsed.data.subject !== undefined ? { subject: parsed.data.subject } : {}),
      ...(parsed.data.body !== undefined ? { body: parsed.data.body } : {}),
      ...(parsed.data.contactPage !== undefined
        ? { contact_page: parsed.data.contactPage || null }
        : {}),
      ...(parsed.data.interests !== undefined ? { interests: parsed.data.interests } : {}),
      ...(parsed.data.evidenceUrl !== undefined
        ? { evidence_url: parsed.data.evidenceUrl || null }
        : {}),
      ...(parsed.data.resumeApplicationId !== undefined
        ? { resume_application_id: parsed.data.resumeApplicationId }
        : {}),
      ...(parsed.data.resumeAttached !== undefined
        ? { resume_attached: parsed.data.resumeAttached }
        : {}),
      ...(outreachStatus !== undefined ? { outreach_status: outreachStatus } : {}),
      ...(followUpAt !== undefined ? { follow_up_at: followUpAt } : {}),
      ...(parsed.data.followUpNote !== undefined
        ? { follow_up_note: parsed.data.followUpNote }
        : {}),
      ...(sentAt ? { sent_at: sentAt } : {}),
    }

    let { data, error } = await supabase
      .from('cold_email_drafts')
      .upsert(row, { onConflict: 'user_id,company_key' })
      .select(SELECT_FULL)
      .maybeSingle()

    if (error && isMissingColumnError(error)) {
      const {
        outreach_status: _o,
        follow_up_at: _f,
        follow_up_note: _n,
        sent_at: _s,
        ...baseRow
      } = row
      const retry = await supabase
        .from('cold_email_drafts')
        .upsert(baseRow, { onConflict: 'user_id,company_key' })
        .select(SELECT_BASE)
        .maybeSingle()
      data = retry.data as typeof data
      error = retry.error
    }

    if (error) {
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save that draft.' })
    }

    return NextResponse.json({ draft: data ? mapRow(data as Record<string, unknown>) : null })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save that draft.' })
  }
}

export async function DELETE(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const url = new URL(request.url)
    const companyKey = url.searchParams.get('companyKey')?.trim()
    if (!companyKey) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'companyKey required'), { status: 400 })
    }
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase
      .from('cold_email_drafts')
      .delete()
      .eq('user_id', userId)
      .eq('company_key', companyKey)
    if (error) {
      return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not delete that draft.' })
    }
    return NextResponse.json({ ok: true })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not delete that draft.' })
  }
}
