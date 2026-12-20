import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { z } from 'zod'
import { generateWithFallback } from '@/lib/ai/gemini'
import { ageFromMetadata, eligibilityForAge } from '@/lib/jobs/eligibility'
import { apiErrorBody } from '@/lib/api/error-codes'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  company: z.string().trim().min(2).max(120),
  interests: z.string().trim().max(240).optional().default(''),
  evidenceUrl: z.string().url().optional(),
  contactValue: z.string().trim().max(200).optional(),
  applicationId: z.string().uuid().optional(),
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
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok || age == null) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Age required'), { status: 403 })
    }

    let resumeExcerpt = ''
    if (parsed.data.applicationId) {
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
      // Explicit: client must only offer copy — never auto-send.
      delivery: 'copy_only',
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not draft email'
    return NextResponse.json(apiErrorBody('JOB_ADVICE_FAILED', message), { status: 500 })
  }
}
