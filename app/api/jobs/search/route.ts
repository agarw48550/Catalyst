import { NextResponse } from 'next/server'
import { parseJobSearchFilters } from '@/lib/jobs/filters'
import { searchLiveJobs } from '@/lib/jobs/search'
import { validateListingUrls } from '@/lib/jobs/url-validate'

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

  const result = await searchLiveJobs(parsed.filters)
  if (result.ok && result.jobs.length > 0) {
    result.jobs = await validateListingUrls(result.jobs)
  }
  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
