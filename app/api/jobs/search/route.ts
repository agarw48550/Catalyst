import { NextResponse } from 'next/server'
import { parseJobSearchFilters } from '@/lib/jobs/filters'
import { searchPublicJobs } from '@/lib/jobs/public-search'
import { geoHeadersFromRequest } from '@/lib/jobs/location-context'
import { ageFromMetadata } from '@/lib/jobs/eligibility'

export const runtime = 'nodejs'

async function signedInAge(): Promise<number | null> {
  try {
    const { auth, clerkClient } = await import('@clerk/nextjs/server')
    const session = await auth()
    if (!session.userId) return null
    const client = await clerkClient()
    const user = await client.users.getUser(session.userId)
    return ageFromMetadata(user.publicMetadata)
  } catch {
    return null
  }
}

export async function GET(request: Request) {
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
  // Validation + pagination happen inside searchPublicJobs so totals match pages.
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
