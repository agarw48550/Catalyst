import {
  JOB_PAGE_SIZE,
  adzunaConfigured,
  jobSearchEnvFromProcess,
  type JobListing,
  type JobSearchFilters,
  type JobSearchNotice,
  type JobSource,
} from './filters'
import {
  gatherJobCandidatesDetailed,
  type JobCandidate,
} from './aggregate'
import type { GeoHeaders, ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'

export interface PublicJobSearchResult {
  ok: boolean
  jobs: JobListing[]
  page: number
  hasMore: boolean
  /** Total matches before pagination. */
  total: number
  notice: JobSearchNotice
  adzunaConfigured: boolean
  sources: string[]
  location: Pick<
    ResolvedLocation,
    'label' | 'country' | 'countryCode' | 'currency' | 'currencySymbol'
  >
}

function listingSource(source: string): JobSource {
  if (source === 'adzuna' || source === 'jobicy' || source === 'jooble') return source
  return 'web'
}

function workplaceFromCandidate(
  candidate: JobCandidate,
  pollWorkplace: JobPoll['workplace']
): JobListing['workplace'] {
  if (candidate.verifiedRemote) return 'remote'
  if (pollWorkplace === 'hybrid' || pollWorkplace === 'onsite' || pollWorkplace === 'remote') {
    return pollWorkplace
  }
  return 'unspecified'
}

export function filtersToPoll(filters: JobSearchFilters): JobPoll {
  const kind = filters.jobType === 'internship' ? 'internship' : 'job'
  return {
    kind,
    field: filters.query.trim(),
    location: filters.location.trim(),
    workplace: filters.workplace,
    experience: filters.experience === 'any' ? undefined : filters.experience,
    skills: '',
    postedWithin: filters.postedWithin === 'any' ? undefined : filters.postedWithin,
    language: 'en',
    resultMode: 'listings',
  }
}

function listingId(seed: string): string {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `job-${(hash >>> 0).toString(36)}`
}

export function candidateToListing(candidate: JobCandidate, poll: JobPoll): JobListing {
  const idSeed = `${candidate.source}:${candidate.url || candidate.title}:${candidate.company}`
  return {
    id: listingId(idSeed),
    title: candidate.title,
    company: candidate.company,
    location: candidate.location,
    description: candidate.description || '',
    salary: candidate.salary || null,
    salaryAmount: null,
    postedDate: candidate.datePosted || null,
    url: candidate.url,
    workplace: workplaceFromCandidate(candidate, poll.workplace),
    jobType: candidate.jobType,
    level: null,
    source: listingSource(candidate.source),
  }
}

function noticeForPool(
  candidates: JobCandidate[],
  hasAdzuna: boolean
): JobSearchNotice {
  if (candidates.length === 0) return null
  const sources = new Set(candidates.map((row) => row.source))
  const hasKeyed = sources.has('adzuna') || sources.has('jooble')
  const hasRemoteFeed =
    sources.has('jobicy') ||
    sources.has('remotive') ||
    sources.has('himalayas') ||
    sources.has('arbeitnow')
  const hasLocal =
    [...sources].some(
      (source) =>
        source === 'greenhouse' ||
        source === 'lever' ||
        source === 'ashby' ||
        source === 'smartrecruiters' ||
        source === 'mycareersfuture' ||
        source === 'web'
    ) || hasKeyed

  if (hasAdzuna && hasKeyed && hasRemoteFeed) return 'mixed'
  if (!hasLocal && hasRemoteFeed) return 'remote_only'
  return null
}

/**
 * Public /jobs board search — same keyless multi-source, location-tiered
 * gather as the signed-in match pipeline (without Tavily/enrich for speed).
 */
export async function searchPublicJobs(
  filters: JobSearchFilters,
  options: {
    geo?: GeoHeaders
    fetchImpl?: typeof fetch
    resolvedLocation?: ResolvedLocation
  } = {}
): Promise<PublicJobSearchResult> {
  const env = jobSearchEnvFromProcess()
  const hasAdzuna = adzunaConfigured(env)
  const poll = filtersToPoll(filters)

  if (!poll.field || poll.field.length < 2) {
    return {
      ok: false,
      jobs: [],
      page: filters.page,
      hasMore: false,
      total: 0,
      notice: 'error',
      adzunaConfigured: hasAdzuna,
      sources: [],
      location: {
        label: filters.location || 'India',
        country: 'India',
        countryCode: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
      },
    }
  }

  try {
    const detailed = await gatherJobCandidatesDetailed(poll, {
      geo: options.geo,
      fetchImpl: options.fetchImpl,
      resolvedLocation: options.resolvedLocation,
      skipEnrich: true,
      skipTavily: true,
    })

    const listings = detailed.candidates.map((row) => candidateToListing(row, poll))
    const start = (Math.max(1, filters.page) - 1) * JOB_PAGE_SIZE
    const pageJobs = listings.slice(start, start + JOB_PAGE_SIZE)
    const sources = [...new Set(detailed.candidates.map((row) => row.source))]

    return {
      ok: true,
      jobs: pageJobs,
      page: filters.page,
      hasMore: start + JOB_PAGE_SIZE < listings.length,
      total: listings.length,
      notice: noticeForPool(detailed.candidates, hasAdzuna),
      adzunaConfigured: hasAdzuna,
      sources,
      location: {
        label: detailed.location.label,
        country: detailed.location.country || detailed.location.label,
        countryCode: detailed.location.countryCode,
        currency: detailed.location.currency,
        currencySymbol: detailed.location.currencySymbol,
      },
    }
  } catch {
    return {
      ok: false,
      jobs: [],
      page: filters.page,
      hasMore: false,
      total: 0,
      notice: 'error',
      adzunaConfigured: hasAdzuna,
      sources: [],
      location: {
        label: filters.location || 'India',
        country: 'India',
        countryCode: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
      },
    }
  }
}
