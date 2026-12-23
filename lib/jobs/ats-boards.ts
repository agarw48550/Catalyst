/**
 * Keyless structured job sources: Greenhouse / Lever board APIs,
 * Singapore MyCareersFuture, and Remotive remote feed.
 * Region-tagged seed boards — Tavily is not used here.
 */

import type { JobCountryCode, ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import { pollToSearchQuery } from './poll'
import type { SourceHealthLog } from './source-health'

/** Minimal candidate shape shared with aggregate.JobCandidate. */
export interface AtsJobCandidate {
  title: string
  company: string
  location: string
  description: string
  url: string
  jobType: string | null
  source: string
  verifiedRemote?: boolean
  datePosted?: string
}

export type AtsProvider = 'greenhouse' | 'lever' | 'ashby'

export interface AtsBoardSeed {
  provider: AtsProvider
  /** Board slug in the public API. */
  slug: string
  company: string
  /** Countries this board commonly hires in. */
  regions: JobCountryCode[]
  /** Loose role tags for filtering which boards to hit. */
  fields?: string[]
}

/** Curated, verified public boards (probed against live APIs). */
export const ATS_BOARD_SEEDS: AtsBoardSeed[] = [
  // Singapore-heavy
  { provider: 'greenhouse', slug: 'govtech', company: 'GovTech', regions: ['SG'], fields: ['software', 'engineer', 'data', 'product', 'design'] },
  { provider: 'greenhouse', slug: 'squarepointcapital', company: 'Squarepoint Capital', regions: ['SG', 'IN', 'GB', 'US'], fields: ['software', 'quant', 'engineer', 'developer'] },
  { provider: 'lever', slug: 'csit', company: 'CSIT', regions: ['SG'], fields: ['software', 'engineer', 'security', 'data'] },
  // India + APAC tech
  { provider: 'greenhouse', slug: 'freshworks', company: 'Freshworks', regions: ['IN', 'SG', 'US', 'OTHER'], fields: ['software', 'engineer', 'product', 'data', 'support'] },
  { provider: 'greenhouse', slug: 'browserstack', company: 'BrowserStack', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'qa', 'product'] },
  { provider: 'greenhouse', slug: 'razorpay', company: 'Razorpay', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'design'] },
  { provider: 'greenhouse', slug: 'postman', company: 'Postman', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'product', 'design'] },
  // Global tech (often hire SG / IN / remote)
  { provider: 'greenhouse', slug: 'stripe', company: 'Stripe', regions: ['SG', 'IN', 'US', 'GB', 'OTHER'], fields: ['software', 'engineer', 'data'] },
  { provider: 'greenhouse', slug: 'databricks', company: 'Databricks', regions: ['IN', 'SG', 'US', 'GB', 'OTHER'], fields: ['software', 'data', 'ml', 'engineer'] },
  { provider: 'greenhouse', slug: 'cloudflare', company: 'Cloudflare', regions: ['SG', 'IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'] },
  { provider: 'greenhouse', slug: 'dropbox', company: 'Dropbox', regions: ['US', 'OTHER'], fields: ['software', 'engineer'] },
  { provider: 'greenhouse', slug: 'figma', company: 'Figma', regions: ['US', 'OTHER', 'IN'], fields: ['software', 'design', 'engineer'] },
  { provider: 'greenhouse', slug: 'asana', company: 'Asana', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'product'] },
  { provider: 'greenhouse', slug: 'airbnb', company: 'Airbnb', regions: ['US', 'OTHER', 'IN'], fields: ['software', 'engineer', 'data'] },
  { provider: 'greenhouse', slug: 'wise', company: 'Wise', regions: ['SG', 'IN', 'GB', 'OTHER'], fields: ['software', 'engineer', 'data'] },
  { provider: 'greenhouse', slug: 'monzo', company: 'Monzo', regions: ['GB', 'OTHER'], fields: ['software', 'engineer', 'data'] },
  { provider: 'greenhouse', slug: 'shopify', company: 'Shopify', regions: ['US', 'CA', 'OTHER', 'IN'], fields: ['software', 'engineer', 'data', 'product'] },
  { provider: 'ashby', slug: 'notion', company: 'Notion', regions: ['US', 'OTHER', 'IN', 'SG'], fields: ['software', 'engineer', 'product', 'design'] },
]

function queryVariants(field: string, kind: JobPoll['kind']): string[] {
  const base = field.trim() || 'software engineering'
  const out = [base]
  if (/software\s+engineer|\bswe\b/i.test(base)) {
    out.push('software engineer', 'software developer', 'SWE', 'backend', 'full stack', 'frontend')
    if (kind === 'internship') out.push('SWE intern', 'software engineer intern')
  } else if (/data\s+scien|data\s+science/i.test(base)) {
    out.push('data scientist', 'data analyst', 'machine learning', 'ML engineer')
  } else if (/data\s+analy/i.test(base)) {
    out.push('data analyst', 'business analyst', 'analytics')
  }
  return [...new Set(out.map((item) => item.toLowerCase()))]
}

function titleMatchesQuery(title: string, poll: JobPoll): boolean {
  const variants = queryVariants(poll.field, poll.kind)
  const hay = title.toLowerCase()
  if (variants.some((variant) => hay.includes(variant))) return true
  const tokens = poll.field
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/i)
    .filter((bit) => bit.length >= 2)
  if (tokens.length === 0) return true
  const hit = tokens.filter((token) => hay.includes(token)).length
  return hit >= Math.min(2, tokens.length) || (tokens.length === 1 && hit === 1)
}

function locationMatchesRegion(location: string, regions: JobCountryCode[], search: ResolvedLocation): boolean {
  const place = location.toLowerCase()
  if (search.countryCode === 'SG') {
    return /\bsingapore\b|\bsg\b/i.test(place) || regions.includes('SG')
  }
  if (search.countryCode === 'IN') {
    if (/\bindia\b|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram/i.test(place)) {
      return true
    }
    // Keep multi-office listings that explicitly include India cities.
    return regions.includes('IN') && /\bbangalore\b|\bmumbai\b|\bdelhi\b|\bindia\b/i.test(place)
  }
  if (search.city && place.includes(search.city.toLowerCase())) return true
  if (search.country && place.includes(search.country.toLowerCase())) return true
  return regions.includes(search.countryCode) || regions.includes('OTHER')
}

function internshipOk(title: string, kind: JobPoll['kind']): boolean {
  const intern = /\bintern(?:ship)?\b|\btrainee\b|\battachment\b/i.test(title)
  if (kind === 'internship') return intern || /\bearly[\s-]?career\b|\bgraduate\b/i.test(title)
  return !intern
}

function boardsForSearch(search: ResolvedLocation, poll: JobPoll): AtsBoardSeed[] {
  const field = poll.field.toLowerCase()
  return ATS_BOARD_SEEDS.filter((board) => {
    if (!board.regions.includes(search.countryCode) && !board.regions.includes('OTHER')) {
      // Still allow SG boards when searching Singapore even if tagged narrowly.
      if (!(search.countryCode === 'SG' && board.regions.includes('SG'))) return false
    }
    if (!board.fields || board.fields.length === 0) return true
    return board.fields.some((tag) => field.includes(tag) || tag.includes(field.split(/\s+/)[0] || ''))
  }).slice(0, 12)
}

async function fetchGreenhouseBoard(
  seed: AtsBoardSeed,
  poll: JobPoll,
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<AtsJobCandidate[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(seed.slug)}/jobs?content=false`
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
    signal: AbortSignal.timeout(4_000),
  })
  if (!response.ok) throw new Error(`greenhouse ${seed.slug} ${response.status}`)
  const payload = (await response.json()) as {
    jobs?: Array<{
      id?: number
      title?: string
      absolute_url?: string
      updated_at?: string
      location?: { name?: string }
    }>
  }
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const absolute = String(job.absolute_url || '').trim()
    const location = String(job.location?.name || '').trim()
    if (!title || !absolute) continue
    if (!internshipOk(title, poll.kind)) continue
    if (!titleMatchesQuery(title, poll)) continue
    if (location && !locationMatchesRegion(location, seed.regions, search)) {
      // Multi-city strings often list Singapore among others — keep if named.
      if (!location.toLowerCase().includes((search.city || search.country || '').toLowerCase())) {
        if (search.countryCode === 'SG' && !/\bsingapore\b/i.test(location)) continue
        if (search.countryCode === 'IN' && !/\bindia\b|bangalore|mumbai|delhi|hyderabad|pune|chennai/i.test(location)) {
          continue
        }
      }
    }
    out.push({
      title,
      company: seed.company,
      location: location || search.label,
      description: `${title} at ${seed.company}. Open role — see the listing for responsibilities and requirements.`,
      url: absolute,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'greenhouse',
      datePosted: typeof job.updated_at === 'string' ? job.updated_at : undefined,
      verifiedRemote: /\bremote\b/i.test(`${title} ${location}`),
    })
    if (out.length >= 12) break
  }
  return out
}

async function fetchLeverBoard(
  seed: AtsBoardSeed,
  poll: JobPoll,
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<AtsJobCandidate[]> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(seed.slug)}?mode=json`
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
    signal: AbortSignal.timeout(4_000),
  })
  if (!response.ok) throw new Error(`lever ${seed.slug} ${response.status}`)
  const jobs = (await response.json()) as Array<{
    id?: string
    text?: string
    hostedUrl?: string
    createdAt?: number
    categories?: { location?: string; commitment?: string; team?: string }
  }>
  if (!Array.isArray(jobs)) return []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.text || '').trim()
    const absolute = String(job.hostedUrl || '').trim()
    const location = String(job.categories?.location || '').trim()
    if (!title || !absolute) continue
    if (!internshipOk(title, poll.kind)) continue
    if (!titleMatchesQuery(title, poll)) continue
    if (location && search.countryCode === 'SG' && !/\bsingapore\b|\bsg\b/i.test(location)) continue
    out.push({
      title,
      company: seed.company,
      location: location || search.label,
      description: `${title} at ${seed.company}. ${job.categories?.team || ''}`.trim(),
      url: absolute,
      jobType: poll.kind === 'internship' ? 'internship' : job.categories?.commitment || null,
      source: 'lever',
      datePosted:
        typeof job.createdAt === 'number' ? new Date(job.createdAt).toISOString() : undefined,
      verifiedRemote: /\bremote\b/i.test(`${title} ${location}`),
    })
    if (out.length >= 12) break
  }
  return out
}

async function fetchAshbyBoard(
  seed: AtsBoardSeed,
  poll: JobPoll,
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<AtsJobCandidate[]> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(seed.slug)}`
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
    signal: AbortSignal.timeout(4_000),
  })
  if (!response.ok) throw new Error(`ashby ${seed.slug} ${response.status}`)
  const payload = (await response.json()) as {
    jobs?: Array<{
      id?: string
      title?: string
      jobUrl?: string
      location?: string
      isRemote?: boolean
      publishedAt?: string
      department?: string
    }>
  }
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const absolute = String(job.jobUrl || '').trim()
    const location = String(job.location || '').trim()
    if (!title || !absolute) continue
    if (!internshipOk(title, poll.kind)) continue
    if (!titleMatchesQuery(title, poll)) continue
    if (location && search.countryCode === 'SG' && !/\bsingapore\b|\bsg\b/i.test(location) && !job.isRemote) {
      continue
    }
    out.push({
      title,
      company: seed.company,
      location: location || (job.isRemote ? 'Remote' : search.label),
      description: `${title} at ${seed.company}${job.department ? ` · ${job.department}` : ''}.`,
      url: absolute,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'ashby',
      datePosted: typeof job.publishedAt === 'string' ? job.publishedAt : undefined,
      verifiedRemote: Boolean(job.isRemote) || /\bremote\b/i.test(`${title} ${location}`),
    })
    if (out.length >= 12) break
  }
  return out
}

function runBoardFetch(
  seed: AtsBoardSeed,
  poll: JobPoll,
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<AtsJobCandidate[]> {
  if (seed.provider === 'greenhouse') return fetchGreenhouseBoard(seed, poll, search, fetchImpl)
  if (seed.provider === 'ashby') return fetchAshbyBoard(seed, poll, search, fetchImpl)
  return fetchLeverBoard(seed, poll, search, fetchImpl)
}

export async function fetchAtsSeedCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const boards = boardsForSearch(search, poll)
  const batches = await Promise.all(
    boards.map(async (seed) => {
      const runner = async () => runBoardFetch(seed, poll, search, fetchImpl)
      if (options.health) {
        return options.health.track(seed.provider, 'primary', runner)
      }
      try {
        return await runner()
      } catch {
        return []
      }
    })
  )
  return batches.flat()
}

/** Singapore MyCareersFuture public search API (no key). */
export async function fetchMyCareersFutureCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  if (search.countryCode !== 'SG' && !/\bsingapore\b|\bsg\b/i.test(poll.location || '')) {
    return []
  }
  const fetchImpl = options.fetchImpl ?? fetch
  // When filtering by Internship/Attachment, omit the redundant "internship" keyword
  // (MCF returns empty for "software engineer internship" + that employment type).
  const query =
    poll.kind === 'internship'
      ? (poll.field || 'software engineer').trim()
      : pollToSearchQuery(poll) || poll.field
  const runner = async () => {
    const url = new URL('https://api.mycareersfuture.gov.sg/v2/jobs')
    url.searchParams.set('search', query)
    url.searchParams.set('limit', '20')
    if (poll.kind === 'internship') {
      // MyCareersFuture rejects bare "Internship"; Attachment is the accepted enum.
      url.searchParams.set('employmentTypes', 'Internship/Attachment')
    }
    const response = await fetchImpl(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(5_000),
    })
    if (!response.ok) throw new Error(`mycareersfuture ${response.status}`)
    const payload = (await response.json()) as {
      results?: Array<{
        uuid?: string
        title?: string
        description?: string
        postedCompany?: { name?: string }
        address?: { postalCode?: string; block?: string; street?: string }
        metadata?: { totalNumberOfView?: number }
        status?: string
      }>
    }
    const results = Array.isArray(payload.results) ? payload.results : []
    const out: AtsJobCandidate[] = []
    for (const job of results) {
      const title = String(job.title || '').trim()
      const uuid = String(job.uuid || '').trim()
      if (!title || !uuid) continue
      if (!internshipOk(title, poll.kind) && poll.kind === 'internship') continue
      const company = String(job.postedCompany?.name || '').trim() || 'See listing'
      const description = String(job.description || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600)
      out.push({
        title,
        company,
        location: 'Singapore',
        description: description || `${title} at ${company} in Singapore.`,
        url: `https://www.mycareersfuture.gov.sg/job/${uuid}`,
        jobType: poll.kind === 'internship' ? 'internship' : null,
        source: 'mycareersfuture',
      })
      if (out.length >= 16) break
    }
    return out
  }
  if (options.health) return options.health.track('mycareersfuture', 'primary', runner)
  try {
    return await runner()
  } catch {
    return []
  }
}

/** Remotive remote jobs (keyless). */
export async function fetchRemotiveCandidates(
  poll: JobPoll,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const runner = async () => {
    const url = new URL('https://remotive.com/api/remote-jobs')
    url.searchParams.set('search', poll.field || 'software')
    url.searchParams.set('limit', '20')
    const response = await fetchImpl(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(5_000),
    })
    if (!response.ok) throw new Error(`remotive ${response.status}`)
    const payload = (await response.json()) as {
      jobs?: Array<{
        id?: number
        url?: string
        title?: string
        company_name?: string
        description?: string
        candidate_required_location?: string
        publication_date?: string
        job_type?: string
      }>
    }
    const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
    const out: AtsJobCandidate[] = []
    for (const job of jobs) {
      const title = String(job.title || '').trim()
      const absolute = String(job.url || '').trim()
      if (!title || !absolute) continue
      if (!internshipOk(title, poll.kind)) continue
      if (!titleMatchesQuery(title, poll)) continue
      out.push({
        title,
        company: String(job.company_name || 'Company').trim(),
        location: String(job.candidate_required_location || 'Remote').trim() || 'Remote',
        description: String(job.description || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 600),
        url: absolute,
        jobType: job.job_type || (poll.kind === 'internship' ? 'internship' : null),
        source: 'remotive',
        datePosted: typeof job.publication_date === 'string' ? job.publication_date : undefined,
        verifiedRemote: true,
      })
      if (out.length >= 12) break
    }
    return out
  }
  if (options.health) return options.health.track('remotive', 'primary', runner)
  try {
    return await runner()
  } catch {
    return []
  }
}
