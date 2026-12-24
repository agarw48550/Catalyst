import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { z } from 'zod'
import { generateWithFallback } from '@/lib/ai/gemini'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { apiErrorBody } from '@/lib/api/error-codes'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { optionalHttpUrlSchema } from '@/lib/security/http-url'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { logAndRespond } from '@/lib/api/route-errors'

const bodySchema = z.object({
  company: z.string().trim().min(2).max(120),
  interests: z.string().trim().max(240).optional().default(''),
  evidenceUrl: optionalHttpUrlSchema,
  contactValue: z.string().trim().max(200).optional(),
  applicationId: z.string().uuid().optional(),
  /** Optional pasted resume from onboarding session — never invent beyond this. */
  resumeText: z.string().trim().max(8000).optional(),
})

function cleanText(text: string): string {
  return text
    .trim()
    .replace(/^```(?:\w+)?\n?/, '')
    .replace(/\n?```$/, '')
    .trim()
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `outreach-draft:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many draft requests. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }

    const raw = await request.json().catch(() => null)
    if (raw === null) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid JSON body.'), { status: 400 })
    }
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
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok || age == null) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Age required'), { status: 403 })
    }

    let resumeExcerpt = String(parsed.data.resumeText || '').slice(0, 1200)
    if (!resumeExcerpt && parsed.data.applicationId) {
      const supabase = await createSupabaseServerClient()
      const { data } = await supabase
        .from('job_applications')
        .select('resume_text, job_title')
        .eq('id', parsed.data.applicationId)
        .eq('user_id', userId)
        .maybeSingle()
      resumeExcerpt = String(data?.resume_text || '').slice(0, 1200)
    }

    const firstName =
      user.firstName ||
      user.fullName?.split(/\s+/)[0] ||
      'a secondary school student'

    const prompt = `Write a short cold email a ${age}-year-old student can copy-paste to ask about a short work attachment, job shadowing, or high-school internship.

COMPANY: ${parsed.data.company}
STUDENT INTERESTS: ${parsed.data.interests || 'this field'}
PUBLIC CONTACT: ${parsed.data.contactValue || 'careers / contact page'}
EVIDENCE (why this company may take school students): ${parsed.data.evidenceUrl || 'n/a'}
RESUME EXCERPT (optional):
${resumeExcerpt || '(none provided — keep the ask humble and general)'}

Return ONLY JSON:
{
  "subject": "...",
  "body": "plain text email body with line breaks"
}

Rules:
- Polite, concise (under 160 words), student-appropriate — no slang, no entitlement.
- Mention interest + ask about short school-holiday / work-shadow opportunities.
- Do not claim the student was invited or referred.
- Do not invent awards, grades, or experience.
- Sign off as ${firstName}.
- The app will NOT send this email — write it for the student to copy.`

    const result = await generateWithFallback({ prompt, maxTokens: 800, temperature: 0.4 })
    let subject = `Work attachment enquiry — ${firstName}`
    let body = cleanText(result.text)
    try {
      const json = JSON.parse(cleanText(result.text)) as { subject?: string; body?: string }
      if (json.subject) subject = String(json.subject).slice(0, 160)
      if (json.body) body = String(json.body).slice(0, 2500)
    } catch {
      // keep plain text body
    }

    return NextResponse.json({
      subject,
      body,
      delivery: 'copy_only',
    })
  } catch (error: unknown) {
    return logAndRespond(error, { code: 'JOB_ADVICE_FAILED', fallback: 'Could not draft that email.' })
  }
}
