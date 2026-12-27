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
import { listingIdentityKey } from './listing-url'
import { validateListingUrls } from './url-validate'
import { listingDisplayTitle } from './company-from-title'
import { displayCompanyName } from './location-match'
import { shouldDropForYouthOrInternship } from './filters'
import type { JobWidenNote } from './widen-note'

export interface PublicJobSearchResult {
  ok: boolean
  jobs: JobListing[]
  page: number
  hasMore: boolean
  /** Total matches after validation / dedupe, before pagination. */
  total: number
  /** Count of entry/junior-like titles in the full (pre-page) set. */
  entryCount: number
  /** Total pages for the current result set. */
  pageCount: number
  notice: JobSearchNotice
  adzunaConfigured: boolean
  sources: string[]
  /** @deprecated Prefer widenNotes for i18n. */
  widenNote?: string | null
  kindNote?: string | null
  widenNotes?: JobWidenNote[] | null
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
    title: listingDisplayTitle(candidate.title),
    company: displayCompanyName(candidate.company) || candidate.company,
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
    sources.has('arbeitnow') ||
    sources.has('remoteok')
  const hasLocal =
    [...sources].some(
      (source) =>
        source === 'greenhouse' ||
        source === 'lever' ||
        source === 'ashby' ||
        source === 'smartrecruiters' ||
        source === 'mycareersfuture' ||
        source === 'web' ||
        source === 'reed' ||
        source === 'devitjobs' ||
        source === 'usajobs' ||
        source === 'careerjet' ||
        source === 'findwork' ||
        source === 'aijobs' ||
        source === 'aidevjobs' ||
        source === 'jobs2careers'
    ) || hasKeyed

  if (hasAdzuna && hasKeyed && hasRemoteFeed) return 'mixed'
  // Only claim "remote listings" when the pool is remote-only.
  if (!hasLocal && hasRemoteFeed) return 'remote_only'
  return null
}

function dedupeListings(listings: JobListing[]): JobListing[] {
  const seen = new Set<string>()
  const out: JobListing[] = []
  for (const job of listings) {
    const key = listingIdentityKey(job.url) || job.url
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(job)
  }
  return out
}

export function juniorScore(title: string): number {
  if (/\b(?:intern|trainee|graduate|fresher|apprentice|junior|jr\.?|entry|associate|campus|early[\s-]?career)\b/i.test(title)) {
    return 40
  }
  if (/\b(?:senior|sr\.?|staff|principal|lead|manager|director|head of|vp|chief)\b/i.test(title)) {
    return -35
  }
  if (/\b(?:software engineer|developer|sde|analyst)\b/i.test(title)) return 12
  return 0
}

export function isEntryLikeTitle(title: string): boolean {
  return juniorScore(title) >= 40
}

/** Soft-prefer junior/entry titles for the student-focused public board. */
export function rankPublicListings(listings: JobListing[], experience: JobSearchFilters['experience']): JobListing[] {
  const preferEntry = experience === 'entry' || experience === 'any'
  if (!preferEntry) return listings
  return [...listings].sort((a, b) => juniorScore(b.title) - juniorScore(a.title))
}

/**
 * Public /jobs board search — same keyless multi-source, location-tiered
 * gather as the signed-in match pipeline (without Tavily/enrich for speed).
 * Validates + dedupes before pagination so totals and page sizes stay honest.
 */
export async function searchPublicJobs(
  filters: JobSearchFilters,
  options: {
    geo?: GeoHeaders
    fetchImpl?: typeof fetch
    resolvedLocation?: ResolvedLocation
    skipValidate?: boolean
    age?: number | null
  } = {}
): Promise<PublicJobSearchResult> {
  const env = jobSearchEnvFromProcess()
  const hasAdzuna = adzunaConfigured(env)
  const poll = filtersToPoll(filters)
  const emptyLocation = {
    label: filters.location || 'India',
    country: 'India',
    countryCode: 'IN' as const,
    currency: 'INR',
    currencySymbol: '₹',
  }

  if (!poll.field || poll.field.length < 2) {
    return {
      ok: false,
      jobs: [],
      page: filters.page,
      hasMore: false,
      total: 0,
      entryCount: 0,
      pageCount: 0,
      notice: 'error',
      adzunaConfigured: hasAdzuna,
      sources: [],
      location: emptyLocation,
    }
  }

  try {
    const detailed = await gatherJobCandidatesDetailed(poll, {
      geo: options.geo,
      fetchImpl: options.fetchImpl,
      resolvedLocation: options.resolvedLocation,
      skipEnrich: true,
      skipTavily: true,
      age: options.age ?? null,
    })

    let listings = detailed.candidates.map((row) => candidateToListing(row, poll))
    listings = dedupeListings(listings)
    if (options.age != null && options.age < 18) {
      listings = listings.filter(
        (job) =>
          !shouldDropForYouthOrInternship(job, {
            age: options.age,
            kind: poll.kind,
            experience: filters.experience,
          }),
      )
    }
    if (filters.jobType === 'internship') {
      listings = listings.filter((job) =>
        /\b(?:intern(?:ship)?|trainee|attachment)\b/i.test(`${job.title} ${job.description} ${job.url} ${job.jobType || ''}`),
      )
    }

    if (!options.skipValidate && listings.length > 0) {
      listings = await validateListingUrls(listings, {
        fetchImpl: options.fetchImpl,
        budgetMs: 6_000,
        minKeep: Math.min(JOB_PAGE_SIZE, listings.length),
      })
      listings = dedupeListings(
        listings.map((job) => ({
          ...job,
          company: displayCompanyName(job.company) || job.company,
        }))
      )
    }

    // Gather already ranks nearest first. Keep that order for village searches.
    if (!filters.location.trim()) {
      listings = rankPublicListings(listings, filters.experience)
    }

    const page = Math.max(1, filters.page || 1)
    const start = (page - 1) * JOB_PAGE_SIZE
    const pageJobs = listings.slice(start, start + JOB_PAGE_SIZE)
    const sources = [...new Set(detailed.candidates.map((row) => row.source))]
    const entryCount = listings.filter((job) => isEntryLikeTitle(job.title)).length
    const pageCount = listings.length === 0 ? 0 : Math.ceil(listings.length / JOB_PAGE_SIZE)
    const widenNotes = detailed.location.widenNotes || null

    return {
      ok: true,
      jobs: pageJobs,
      page,
      hasMore: start + JOB_PAGE_SIZE < listings.length,
      total: listings.length,
      entryCount,
      pageCount,
      notice: noticeForPool(detailed.candidates, hasAdzuna),
      adzunaConfigured: hasAdzuna,
      sources,
      widenNote: detailed.location.widenNote || null,
      kindNote: detailed.kindNote || null,
      widenNotes,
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
      entryCount: 0,
      pageCount: 0,
      notice: 'error',
      adzunaConfigured: hasAdzuna,
      sources: [],
      location: emptyLocation,
    }
  }
}
