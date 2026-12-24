import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond } from '@/lib/api/route-errors'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { ageFromMetadata } from '@/lib/jobs/eligibility'
import { isMissingColumnError } from '@/lib/jobs/missing-column'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { buildFollowUpTemplate } from '@/lib/tracker/follow-up-draft'
import { isFollowUpDue, type FollowUpItem } from '@/lib/tracker/status'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { generateWithFallback } from '@/lib/ai/gemini'
import { aiBusyResponse, isAiBusyError } from '@/lib/api/ai-busy'
import { extractLastJsonObject } from '@/lib/ai/extract-json'

const draftBodySchema = z.object({
  kind: z.enum(['job', 'outreach']),
  id: z.string().trim().min(1).max(80),
  useAi: z.boolean().optional().default(false),
})

export async function GET() {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `tracker-follow-ups:get:${userId}`,
      limit: 120,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many follow-up checks. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 120) },
      )
    }

    const supabase = await createSupabaseServerClient()
    const now = new Date()
    const items: FollowUpItem[] = []

    const apps = await supabase
      .from('job_applications')
      .select('id, job_title, company, follow_up_at, tracker_status')
      .eq('user_id', userId)
      .not('follow_up_at', 'is', null)
      .order('follow_up_at', { ascending: true })
      .limit(40)

    if (!apps.error || !isMissingColumnError(apps.error)) {
      for (const row of apps.data || []) {
        const followUpAt = row.follow_up_at
        if (!followUpAt || !isFollowUpDue(followUpAt, now)) continue
        const status = String((row as { tracker_status?: string }).tracker_status || 'saved')
        // Terminal outcomes should not keep nagging for a follow-up.
        if (status === 'offer' || status === 'rejected') continue
        items.push({
          kind: 'job',
          id: row.id,
          title: row.job_title,
          company: row.company,
          followUpAt,
          href: `/applications/${row.id}`,
        })
      }
    }

    const drafts = await supabase
      .from('cold_email_drafts')
      .select('id, company, company_key, follow_up_at, outreach_status')
      .eq('user_id', userId)
      .not('follow_up_at', 'is', null)
      .order('follow_up_at', { ascending: true })
      .limit(40)

    if (!drafts.error || !isMissingColumnError(drafts.error)) {
      for (const row of drafts.data || []) {
        const followUpAt = row.follow_up_at
        if (!followUpAt || !isFollowUpDue(followUpAt, now)) continue
        const status = String((row as { outreach_status?: string }).outreach_status || 'draft')
        if (status === 'replied') continue
        items.push({
          kind: 'outreach',
          id: row.id,
          title: 'Outreach',
          company: row.company,
          followUpAt,
          href: `/dashboard/outreach/compose?company=${encodeURIComponent(row.company)}`,
        })
      }
    }

    items.sort((a, b) => Date.parse(a.followUpAt) - Date.parse(b.followUpAt))
    return NextResponse.json({
      dueCount: items.length,
      items,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'LOAD_FAILED', fallback: 'Could not load follow-ups.' })
  }
}

/** Prefill a polite follow-up draft (template by default; optional AI polish). Never sends. */
export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `tracker-follow-up:${userId}`,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many follow-up drafts. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 30) },
      )
    }

    const raw = await request.json().catch(() => null)
    const parsed = draftBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 },
      )
    }

    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const age = ageFromMetadata(user.publicMetadata)
    const firstName =
      user.firstName || user.fullName?.split(/\s+/)[0] || (age != null && age < 18 ? 'a student' : 'me')

    const supabase = await createSupabaseServerClient()
    let company = 'the company'
    let jobTitle = ''
    let resumeExcerpt = ''

    if (parsed.data.kind === 'job') {
      const { data } = await supabase
        .from('job_applications')
        .select('job_title, company, resume_text')
        .eq('id', parsed.data.id)
        .eq('user_id', userId)
        .maybeSingle()
      if (!data) {
        return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), {
          status: 404,
        })
      }
      company = data.company
      jobTitle = data.job_title
      resumeExcerpt = String(data.resume_text || '').slice(0, 800)
    } else {
      const { data } = await supabase
        .from('cold_email_drafts')
        .select('company, subject, body')
        .eq('id', parsed.data.id)
        .eq('user_id', userId)
        .maybeSingle()
      if (!data) {
        return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Draft not found'), { status: 404 })
      }
      company = data.company
    }

    const template = buildFollowUpTemplate({
      company,
      firstName,
      age,
      kind: parsed.data.kind,
      jobTitle,
    })

    if (!parsed.data.useAi) {
      return NextResponse.json({ ...template, source: 'template', delivery: 'copy_only' })
    }

    const prompt = `Write a short polite follow-up email. Return ONLY JSON {"subject":"...","body":"..."}.
Rules: under 120 words; no invented awards, grades, employers, or referrals; do not claim you were invited.
Audience age: ${age ?? 'unknown'}. ${age != null && age < 18 ? 'Use a secondary-school student tone.' : ''}
Company: ${company}
Role (if any): ${jobTitle || 'n/a'}
Resume excerpt (optional facts only — do not invent beyond this):
${resumeExcerpt || '(none)'}
Sign off as ${firstName}. The app will NOT send this email.`

    const result = await generateWithFallback({
      prompt,
      maxTokens: 600,
      temperature: 0.3,
      expectJson: true,
    })
    let subject = template.subject
    let body = template.body
    try {
      const json = extractLastJsonObject(result.text) as { subject?: string; body?: string }
      if (json.subject) subject = String(json.subject).slice(0, 160)
      if (json.body) body = String(json.body).slice(0, 2500)
    } catch {
      // keep template
    }

    return NextResponse.json({
      subject,
      body,
      source: 'ai',
      delivery: 'copy_only',
      model: result.model,
    })
  } catch (error: unknown) {
    if (isAiBusyError(error)) return aiBusyResponse()
    if (isMissingSupabaseEnv(error)) return dataUnavailableResponse()
    return logAndRespond(error, { code: 'JOB_ADVICE_FAILED', fallback: 'Could not draft that follow-up.' })
  }
}
