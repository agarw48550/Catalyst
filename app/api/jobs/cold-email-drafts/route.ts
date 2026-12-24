import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { companyKeyFromName } from '@/lib/jobs/cold-email'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { optionalHttpUrlSchema } from '@/lib/security/http-url'

const upsertSchema = z.object({
  company: z.string().trim().min(1).max(120),
  companyKey: z.string().trim().min(1).max(80).optional(),
  toAddress: z.string().trim().max(200).optional().default(''),
  subject: z.string().trim().max(200).optional().default(''),
  body: z.string().trim().max(8000).optional().default(''),
  contactPage: optionalHttpUrlSchema,
  interests: z.string().trim().max(240).nullable().optional(),
  evidenceUrl: optionalHttpUrlSchema,
  resumeApplicationId: z.string().uuid().nullable().optional(),
  resumeAttached: z.boolean().optional().default(false),
})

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
      .select(
        'id, company_key, company, to_address, subject, body, contact_page, interests, evidence_url, resume_application_id, resume_attached, updated_at, created_at'
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (companyKey) query = query.eq('company_key', companyKey).limit(1)

    const { data, error } = await query
    if (error) {
      console.error('[cold-email-drafts] list failed', error.code, error.message)
      // Table may not exist yet on older Preview DBs — return empty rather than hard-fail.
      return NextResponse.json({ drafts: [] })
    }

    const drafts = (data || []).map((row) => mapRow(row as Record<string, unknown>))
    if (companyKey) {
      return NextResponse.json({ draft: drafts[0] || null })
    }
    return NextResponse.json({ drafts })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Failed to load drafts'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'LOAD_FAILED', message), {
      status,
    })
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireClerkUserId()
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
    const row = {
      user_id: userId,
      company_key: companyKey,
      company: parsed.data.company,
      to_address: parsed.data.toAddress || '',
      subject: parsed.data.subject || '',
      body: parsed.data.body || '',
      contact_page: parsed.data.contactPage || null,
      interests: parsed.data.interests || null,
      evidence_url: parsed.data.evidenceUrl || null,
      resume_application_id: parsed.data.resumeApplicationId || null,
      resume_attached: parsed.data.resumeAttached,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('cold_email_drafts')
      .upsert(row, { onConflict: 'user_id,company_key' })
      .select(
        'id, company_key, company, to_address, subject, body, contact_page, interests, evidence_url, resume_application_id, resume_attached, updated_at, created_at'
      )
      .maybeSingle()

    if (error) {
      console.error('[cold-email-drafts] upsert failed', error.code, error.message)
      return NextResponse.json(apiErrorBody('SAVE_FAILED', error.message), { status: 500 })
    }

    return NextResponse.json({ draft: data ? mapRow(data as Record<string, unknown>) : null })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Failed to save draft'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', message), {
      status,
    })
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
      return NextResponse.json(apiErrorBody('SAVE_FAILED', error.message), { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    const message = error instanceof Error ? error.message : 'Failed to delete draft'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', message), {
      status,
    })
  }
}
