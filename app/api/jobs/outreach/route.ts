import { clerkClient } from '@clerk/nextjs/server'
import { jobPollSchema } from '@/lib/jobs/poll'
import { ageFromMetadata, canUseListingKind, eligibilityForAge } from '@/lib/jobs/eligibility'
import { findOutreachCompanies, type OutreachCompany } from '@/lib/jobs/outreach-companies'
import { apiErrorBody } from '@/lib/api/error-codes'
import { requireClerkUserId } from '@/lib/supabase-clerk'

function ndjsonLine(payload: unknown): string {
  return `${JSON.stringify(payload)}\n`
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `jobs:outreach:${userId}`,
      limit: 10,
      windowMs: 60_000,
    })
    if (!limited.allowed) {
      return Response.json(
        apiErrorBody('INVALID_INPUT', 'Too many outreach searches. Please wait a minute.'),
        { status: 429, headers: rateLimitHeaders(limited, 10) },
      )
    }

    const raw = await request.json().catch(() => null)
    const parsed = jobPollSchema.safeParse(raw)
    if (!parsed.success) {
      return Response.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const { userAgeFromClerkUser } = await import('@/lib/jobs/user-age')
    const age = userAgeFromClerkUser(user)
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok || age == null) {
      return Response.json(
        apiErrorBody('INVALID_INPUT', eligibility.ok ? 'Age required' : eligibility.reason),
        { status: 403 }
      )
    }
    if (!canUseListingKind(age, parsed.data.kind)) {
      return Response.json(
        apiErrorBody('INVALID_INPUT', 'This search kind is not available for your age.'),
        { status: 403 }
      )
    }

    const accept = request.headers.get('accept') || ''
    const wantsStream = accept.includes('ndjson')

    if (!wantsStream) {
      const companies = await findOutreachCompanies(parsed.data, {
        age,
        interests: parsed.data.skills || parsed.data.field,
      })
      return Response.json({
        mode: 'reach_out',
        companies,
        age,
      })
    }

    const encoder = new TextEncoder()
    let lastPartial: OutreachCompany[] = []
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (payload: unknown) => {
          controller.enqueue(encoder.encode(ndjsonLine(payload)))
        }
        try {
          const companies = await findOutreachCompanies(parsed.data, {
            age,
            interests: parsed.data.skills || parsed.data.field,
            onPartial: (partial) => {
              lastPartial = partial
              send({ type: 'partial', companies: partial })
            },
          })
          send({
            type: 'done',
            mode: 'reach_out',
            companies,
            age,
          })
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Outreach search failed'
          console.error('outreach search failed:', message)
          if (lastPartial.length > 0) {
            send({
              type: 'done',
              mode: 'reach_out',
              companies: lastPartial,
              age,
              partial: true,
            })
          } else {
            send({ type: 'error', error: message })
          }
        } finally {
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Outreach search failed'
    console.error('outreach search failed:', message)
    return Response.json(apiErrorBody('JOB_MATCH_FAILED', message), { status: 500 })
  }
}
