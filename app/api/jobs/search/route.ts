import { NextResponse } from 'next/server'
import { parseJobSearchFilters } from '@/lib/jobs/filters'
import { searchPublicJobs } from '@/lib/jobs/public-search'
import { geoHeadersFromRequest } from '@/lib/jobs/location-context'
import { clientIpFromRequest } from '@/lib/security/request-ip'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { userAgeFromClerkUser } from '@/lib/jobs/user-age'
import { eligibilityForAge } from '@/lib/jobs/eligibility'
import { apiErrorBody } from '@/lib/api/error-codes'

export const runtime = 'nodejs'

const SEARCH_IP_LIMIT = 30

async function signedInAge(): Promise<number | null> {
  try {
    const { auth, clerkClient } = await import('@clerk/nextjs/server')
    const session = await auth()
    if (!session.userId) return null
    const client = await clerkClient()
    const user = await client.users.getUser(session.userId)
    return userAgeFromClerkUser(user)
  } catch {
    return null
  }
}

export async function GET(request: Request) {
  const ip = clientIpFromRequest(request)
  const limited = await enforceRateLimit({
    key: `jobs:search:ip:${ip}`,
    limit: SEARCH_IP_LIMIT,
    windowMs: 60_000,
  })
  if (!limited.allowed) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Too many job searches. Please wait a minute.'),
      { status: 429, headers: rateLimitHeaders(limited, SEARCH_IP_LIMIT) },
    )
  }

  const { searchParams } = new URL(request.url)
  const parsed = parseJobSearchFilters({
    query: searchParams.get('query') ?? undefined,
    location: searchParams.get('location') ?? undefined,
    workplace: searchParams.get('workplace') ?? undefined,
    jobType: searchParams.get('jobType') ?? undefined,
    experience: searchParams.get('experience') ?? undefined,
    salaryMin: searchParams.get('salaryMin') ?? undefined,
    salaryMax: searchParams.get('salaryMax') ?? undefined,
    postedWithin: searchParams.get('postedWithin') ?? undefined,
    page: searchParams.get('page') ?? undefined,
  })

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const age = await signedInAge()
  // Signed-in visitors must meet the same age gate as /api/jobs/match.
  // Anonymous visitors may still browse public listings.
  if (age != null) {
    const eligibility = eligibilityForAge(age)
    if (!eligibility.ok) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          eligibility.reason === 'too_young'
            ? 'You need to be at least 12 to search for jobs or internships.'
            : 'Add your age in Settings before searching for jobs.',
        ),
        { status: 403 },
      )
    }
  }

  const result = await searchPublicJobs(parsed.filters, {
    geo: geoHeadersFromRequest(request),
    age,
  })
  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: {
      'Cache-Control': age != null ? 'private, no-store' : 'public, s-maxage=120, stale-while-revalidate=300',
    },
  })
}
