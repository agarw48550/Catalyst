/**
 * Keyless structured job sources: Greenhouse / Lever / Ashby / SmartRecruiters
 * seed boards, Singapore MyCareersFuture, and Remotive remote feed.
 * Seeds are live-probed; dead slugs are omitted.
 */

import type { JobCountryCode, ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import { pollToSearchQuery } from './poll'
import type { SourceHealthLog } from './source-health'
import { cachedJobSource } from './source-cache'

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

export type AtsProvider = 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters'

export interface AtsBoardSeed {
  provider: AtsProvider
  /** Board slug in the public API. */
  slug: string
  company: string
  /** Countries this board commonly hires in. */
  regions: JobCountryCode[]
  /** Loose role tags for filtering which boards to hit. */
  fields?: string[]
  /** Primary India / SG cities for tagging (documentation + ranking hints). */
  cities?: string[]
}

/**
 * Curated public boards (live-probed Dec 2026).
 * India set: 40+ orgs with at least one India-tagged posting across
 * Greenhouse / Lever / Ashby / SmartRecruiters. Workable widgets were empty.
 * Re-verify with: npm run jobs:probe-ats
 */
export const ATS_BOARD_SEEDS: AtsBoardSeed[] = [
  // —— Singapore ——
  { provider: 'greenhouse', slug: 'govtech', company: 'GovTech', regions: ['SG'], fields: ['software', 'engineer', 'data', 'product', 'design'], cities: ['Singapore'] },
  { provider: 'lever', slug: 'csit', company: 'CSIT', regions: ['SG'], fields: ['software', 'engineer', 'security', 'data'], cities: ['Singapore'] },
  { provider: 'greenhouse', slug: 'wise', company: 'Wise', regions: ['SG', 'GB', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Singapore'] },
  { provider: 'greenhouse', slug: 'cloudflare', company: 'Cloudflare', regions: ['SG', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'], cities: ['Singapore'] },

  // —— India-first tech / fintech / consumer (verified live) ——
  { provider: 'greenhouse', slug: 'razorpaysoftwareprivatelimited', company: 'Razorpay', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'design'], cities: ['Bengaluru', 'Gurugram', 'Mumbai'] },
  { provider: 'greenhouse', slug: 'groww', company: 'Groww', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'finance'], cities: ['Bengaluru'] },
  { provider: 'lever', slug: 'paytm', company: 'Paytm', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'finance'], cities: ['Noida', 'Bengaluru', 'Mumbai', 'Hyderabad', 'Coimbatore'] },
  { provider: 'lever', slug: 'meesho', company: 'Meesho', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'design'], cities: ['Bengaluru'] },
  { provider: 'lever', slug: 'cred', company: 'CRED', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data'], cities: ['Bengaluru', 'Hyderabad', 'Delhi'] },
  { provider: 'lever', slug: 'mindtickle', company: 'Mindtickle', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data'], cities: ['Pune', 'Bengaluru'] },
  { provider: 'smartrecruiters', slug: 'Freshworks', company: 'Freshworks', regions: ['IN', 'OTHER'], fields: ['software', 'engineer', 'product', 'support', 'data', 'intern', 'fresher', 'graduate', 'trainee'], cities: ['Chennai', 'Coimbatore', 'Madurai', 'Bengaluru', 'Hyderabad'] },
  { provider: 'smartrecruiters', slug: 'Swiggy', company: 'Swiggy', regions: ['IN'], fields: ['software', 'engineer', 'product', 'data', 'design', 'intern', 'fresher'], cities: ['Bengaluru', 'Hyderabad', 'Mumbai', 'Chennai', 'Coimbatore'] },
  { provider: 'smartrecruiters', slug: 'BoschGroup', company: 'Bosch', regions: ['IN', 'OTHER'], fields: ['software', 'engineer', 'manufacturing', 'electronics', 'data', 'intern', 'trainee', 'apprentice', 'fresher'], cities: ['Bengaluru', 'Coimbatore', 'Hosur', 'Pune'] },
  { provider: 'smartrecruiters', slug: 'RobertBosch', company: 'Robert Bosch', regions: ['IN', 'OTHER'], fields: ['software', 'engineer', 'manufacturing', 'hr', 'intern', 'trainee', 'apprentice'], cities: ['Mysuru', 'Bengaluru', 'Hosur'] },
  { provider: 'smartrecruiters', slug: 'Unacademy', company: 'Unacademy', regions: ['IN'], fields: ['software', 'engineer', 'product', 'education'], cities: ['Bengaluru'] },
  { provider: 'smartrecruiters', slug: 'Upstox', company: 'Upstox', regions: ['IN'], fields: ['software', 'engineer', 'finance', 'data'], cities: ['Sikar', 'Mumbai'] },
  { provider: 'smartrecruiters', slug: 'GenpactIndia', company: 'Genpact', regions: ['IN'], fields: ['software', 'engineer', 'data', 'consulting', 'fresher', 'trainee'], cities: ['Hyderabad', 'Chennai', 'Bengaluru'] },

  // —— Global tech / finance / infra with substantial India hiring (verified) ——
  { provider: 'greenhouse', slug: 'squarepointcapital', company: 'Squarepoint Capital', regions: ['SG', 'IN', 'GB', 'US'], fields: ['software', 'quant', 'engineer', 'developer'], cities: ['Singapore', 'Bengaluru'] },
  { provider: 'greenhouse', slug: 'stripe', company: 'Stripe', regions: ['SG', 'IN', 'US', 'GB', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Singapore'] },
  { provider: 'greenhouse', slug: 'databricks', company: 'Databricks', regions: ['IN', 'SG', 'US', 'GB', 'OTHER'], fields: ['software', 'data', 'ml', 'engineer'], cities: ['Bengaluru', 'Mumbai'] },
  { provider: 'greenhouse', slug: 'okta', company: 'Okta', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'], cities: ['Bengaluru', 'New Delhi'] },
  { provider: 'greenhouse', slug: 'gitlab', company: 'GitLab', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: ['Bengaluru', 'Remote'] },
  { provider: 'greenhouse', slug: 'twilio', company: 'Twilio', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru'] },
  { provider: 'greenhouse', slug: 'mongodb', company: 'MongoDB', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Gurugram', 'Mumbai'] },
  { provider: 'greenhouse', slug: 'zscaler', company: 'Zscaler', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'], cities: ['Bengaluru', 'Mumbai', 'Gurugram'] },
  { provider: 'greenhouse', slug: 'elastic', company: 'Elastic', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Mumbai', 'Delhi'] },
  { provider: 'greenhouse', slug: 'datadog', company: 'Datadog', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Mumbai'] },
  { provider: 'greenhouse', slug: 'anthropic', company: 'Anthropic', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'ml', 'research'], cities: ['Bengaluru', 'Mumbai'] },
  { provider: 'greenhouse', slug: 'coinbase', company: 'Coinbase', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'finance'], cities: ['Remote'] },
  { provider: 'greenhouse', slug: 'figma', company: 'Figma', regions: ['US', 'OTHER', 'IN'], fields: ['software', 'design', 'engineer'], cities: ['Bengaluru'] },
  { provider: 'greenhouse', slug: 'airbnb', company: 'Airbnb', regions: ['US', 'OTHER', 'IN'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Gurugram'] },
  { provider: 'greenhouse', slug: 'duolingo', company: 'Duolingo', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'product', 'education'], cities: ['Bengaluru'] },
  { provider: 'greenhouse', slug: 'fivetran', company: 'Fivetran', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru'] },
  { provider: 'greenhouse', slug: 'mixpanel', company: 'Mixpanel', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data', 'product'], cities: ['Bengaluru'] },
  { provider: 'greenhouse', slug: 'roblox', company: 'Roblox', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: ['Gurugram'] },
  { provider: 'greenhouse', slug: 'adyen', company: 'Adyen', regions: ['IN', 'OTHER', 'US'], fields: ['software', 'engineer', 'finance', 'payments'], cities: ['Mumbai'] },
  { provider: 'greenhouse', slug: 'newrelic', company: 'New Relic', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru', 'Hyderabad'] },
  { provider: 'greenhouse', slug: 'bitwarden', company: 'Bitwarden', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'], cities: ['Bengaluru', 'Remote'] },
  { provider: 'greenhouse', slug: 'pingidentity', company: 'Ping Identity', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'security'], cities: ['Bengaluru', 'Pune'] },
  { provider: 'greenhouse', slug: 'launchdarkly', company: 'LaunchDarkly', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: ['Bengaluru'] },

  // —— Ashby boards with India postings ——
  { provider: 'ashby', slug: 'openai', company: 'OpenAI', regions: ['US', 'OTHER', 'IN'], fields: ['software', 'engineer', 'ml', 'research'], cities: ['Bengaluru', 'Delhi', 'Mumbai'] },
  { provider: 'ashby', slug: 'notion', company: 'Notion', regions: ['US', 'OTHER', 'IN', 'SG'], fields: ['software', 'engineer', 'product', 'design'], cities: ['Hyderabad', 'Remote'] },
  { provider: 'ashby', slug: 'anyscale', company: 'Anyscale', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'ml', 'data'], cities: ['Bengaluru'] },
  { provider: 'ashby', slug: 'vultr', company: 'Vultr', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'infrastructure'], cities: ['Bengaluru', 'Remote'] },
  { provider: 'ashby', slug: 'temporal', company: 'Temporal', regions: ['IN', 'US', 'OTHER'], fields: ['software', 'engineer', 'data'], cities: ['Bengaluru'] },

  // —— Global boards kept for SG / OTHER coverage ——
  { provider: 'greenhouse', slug: 'dropbox', company: 'Dropbox', regions: ['US', 'OTHER'], fields: ['software', 'engineer'], cities: [] },
  { provider: 'greenhouse', slug: 'asana', company: 'Asana', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: [] },
  { provider: 'greenhouse', slug: 'brex', company: 'Brex', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'finance'], cities: [] },
  { provider: 'greenhouse', slug: 'gusto', company: 'Gusto', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: [] },
  { provider: 'greenhouse', slug: 'vercel', company: 'Vercel', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: [] },
  { provider: 'ashby', slug: 'ramp', company: 'Ramp', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'finance'], cities: [] },
  { provider: 'ashby', slug: 'supabase', company: 'Supabase', regions: ['US', 'OTHER'], fields: ['software', 'engineer'], cities: [] },
  { provider: 'ashby', slug: 'linear', company: 'Linear', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'product'], cities: [] },
  { provider: 'ashby', slug: 'webflow', company: 'Webflow', regions: ['US', 'OTHER'], fields: ['software', 'engineer', 'design'], cities: [] },
  { provider: 'ashby', slug: 'resend', company: 'Resend', regions: ['US', 'OTHER'], fields: ['software', 'engineer'], cities: [] },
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

const INDIA_PLACE =
  /\b(?:india|bharat|bengaluru|bangalore|mumbai|delhi|new\s*delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|coimbatore|madurai|nagpur|surat|patna|ranchi|guwahati|mysuru|mysore|mangalore|mangaluru|hubli|hosur|hosahalli|sikar|mohali|faridabad|ghaziabad|chandigarh|bhubaneswar|visakhapatnam|vijayawada|thiruvananthapuram|trivandrum|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|gujarat|rajasthan|uttar\s*pradesh|west\s*bengal|haryana|punjab|odisha|bihar|madhya\s*pradesh|andhra\s*pradesh|assam)\b/i

export function atsTitleMatchesQuery(title: string, poll: JobPoll): boolean {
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

function titleMatchesQuery(title: string, poll: JobPoll): boolean {
  return atsTitleMatchesQuery(title, poll)
}

function locationMatchesRegion(location: string, regions: JobCountryCode[], search: ResolvedLocation): boolean {
  const place = location.toLowerCase()
  if (search.countryCode === 'SG') {
    return /\bsingapore\b|\bsg\b/i.test(place) || regions.includes('SG')
  }
  if (search.countryCode === 'IN') {
    if (INDIA_PLACE.test(place)) return true
    // Keep multi-office listings that explicitly include India cities.
    return regions.includes('IN') && INDIA_PLACE.test(place)
  }
  if (search.city && place.includes(search.city.toLowerCase())) return true
  if (search.region && place.includes(search.region.toLowerCase())) return true
  if (search.country && place.includes(search.country.toLowerCase())) return true
  return regions.includes(search.countryCode) || regions.includes('OTHER')
}

export function atsInternshipOk(title: string, kind: JobPoll['kind']): boolean {
  const intern =
    /\bintern(?:ship)?\b|\btrainee\b|\battachment\b|\bfresher\b|\bapprentice\b|\bstudent\s+program\b/i.test(
      title
    )
  if (kind === 'internship') {
    return (
      intern ||
      /\bearly[\s-]?career\b|\bgraduate\b|\bcampus\b|\buniversity\b|\bnew\s*grad\b|\bjunior\b|\bassociate\b|\bentry[\s-]?level\b|\bSDE[\s-]?1\b|\bengineer\s*1\b/i.test(
        title
      )
    )
  }
  return !intern
}

function internshipOk(title: string, kind: JobPoll['kind']): boolean {
  return atsInternshipOk(title, kind)
}

function boardsForSearch(search: ResolvedLocation, poll: JobPoll): AtsBoardSeed[] {
  const field = poll.field.toLowerCase()
  const searchCity = (search.city || search.originalPlace || search.label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
  const searchAdmin = `${search.admin1 || ''} ${search.admin2 || ''} ${search.region || ''}`.toLowerCase()
  const scored = ATS_BOARD_SEEDS.map((board, index) => {
    const regionHit =
      board.regions.includes(search.countryCode) ||
      board.regions.includes('OTHER') ||
      (search.countryCode === 'SG' && board.regions.includes('SG'))
    if (!regionHit) return null
    const fieldHit =
      !board.fields ||
      board.fields.length === 0 ||
      board.fields.some((tag) => field.includes(tag) || tag.includes(field.split(/\s+/)[0] || ''))
    if (!fieldHit) return null
    const preferCountry = board.regions.includes(search.countryCode) ? 0 : 1
    const cityKeys = (board.cities || []).map((city) => city.toLowerCase().replace(/[^a-z0-9]+/g, ''))
    const matchesSearchCity =
      Boolean(searchCity) &&
      cityKeys.some(
        (city) =>
          city === searchCity ||
          city.includes(searchCity) ||
          searchCity.includes(city) ||
          (searchAdmin && (searchAdmin.includes(city) || city.includes(searchAdmin.replace(/[^a-z0-9]+/g, ''))))
      )
    // Prefer boards tagged with the searched city (Coimbatore / Chennai / Mysuru) over
    // Bengaluru-only pools when widening regional searches.
    const preferMatchingCity = matchesSearchCity ? 0 : 1
    const preferIndiaCity =
      search.countryCode === 'IN' && board.cities && board.cities.length > 0 ? 0 : 1
    return { board, preferCountry, preferMatchingCity, preferIndiaCity, index }
  }).filter(Boolean) as Array<{
    board: AtsBoardSeed
    preferCountry: number
    preferMatchingCity: number
    preferIndiaCity: number
    index: number
  }>

  scored.sort(
    (a, b) =>
      a.preferCountry - b.preferCountry ||
      a.preferMatchingCity - b.preferMatchingCity ||
      a.preferIndiaCity - b.preferIndiaCity ||
      a.index - b.index
  )
  const cap = search.countryCode === 'IN' ? 36 : search.countryCode === 'SG' ? 16 : 18
  return scored.slice(0, cap).map((row) => row.board)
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
      const needle = (search.city || search.region || search.country || '').toLowerCase()
      if (!needle || !location.toLowerCase().includes(needle)) {
        if (search.countryCode === 'SG' && !/\bsingapore\b/i.test(location)) continue
        if (search.countryCode === 'IN' && !INDIA_PLACE.test(location)) continue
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
    if (location && search.countryCode === 'IN' && !INDIA_PLACE.test(location) && !/\bremote\b/i.test(location)) {
      continue
    }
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

async function fetchSmartRecruitersBoard(
  seed: AtsBoardSeed,
  poll: JobPoll,
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<AtsJobCandidate[]> {
  const url = new URL(
    `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(seed.slug)}/postings`
  )
  url.searchParams.set('limit', '100')
  if (search.countryCode === 'IN') url.searchParams.set('country', 'in')
  if (search.countryCode === 'SG') url.searchParams.set('country', 'sg')
  const response = await fetchImpl(url.toString(), {
    headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new Error(`smartrecruiters ${seed.slug} ${response.status}`)
  const payload = (await response.json()) as {
    content?: Array<{
      id?: string
      name?: string
      releasedDate?: string
      location?: {
        city?: string
        region?: string
        country?: string
        fullLocation?: string
        remote?: boolean
      }
      company?: { identifier?: string; name?: string }
      typeOfEmployment?: { label?: string }
    }>
  }
  const jobs = Array.isArray(payload.content) ? payload.content : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.name || '').trim()
    const id = String(job.id || '').trim()
    if (!title || !id) continue
    if (!internshipOk(title, poll.kind)) continue
    if (!titleMatchesQuery(title, poll)) continue
    const loc = job.location
    const location = String(
      loc?.fullLocation || [loc?.city, loc?.region, loc?.country].filter(Boolean).join(', ')
    ).trim()
    if (location && !locationMatchesRegion(location, seed.regions, search) && !loc?.remote) {
      if (search.countryCode === 'IN' && !INDIA_PLACE.test(location) && String(loc?.country || '').toLowerCase() !== 'in') {
        continue
      }
      if (search.countryCode === 'SG' && !/\bsingapore\b|\bsg\b/i.test(location)) continue
    }
    const companySlug = seed.slug
    out.push({
      title,
      company: seed.company,
      location: location || search.label,
      description: `${title} at ${seed.company}. See the listing for responsibilities and requirements.`,
      url: `https://jobs.smartrecruiters.com/${encodeURIComponent(companySlug)}/${encodeURIComponent(id)}`,
      jobType: poll.kind === 'internship' ? 'internship' : job.typeOfEmployment?.label || null,
      source: 'smartrecruiters',
      datePosted: typeof job.releasedDate === 'string' ? job.releasedDate : undefined,
      verifiedRemote: Boolean(loc?.remote) || /\bremote\b/i.test(`${title} ${location}`),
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
    if (
      location &&
      search.countryCode === 'IN' &&
      !INDIA_PLACE.test(location) &&
      !job.isRemote &&
      !/\bremote\b/i.test(location)
    ) {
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
  if (seed.provider === 'smartrecruiters') return fetchSmartRecruitersBoard(seed, poll, search, fetchImpl)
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

/** Remotive remote jobs (keyless). Prefer India/Worldwide when searching India. */
export async function fetchRemotiveCandidates(
  poll: JobPoll,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog; search?: ResolvedLocation } = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const search = options.search
  const runner = async () => {
    const url = new URL('https://remotive.com/api/remote-jobs')
    url.searchParams.set('search', poll.field || 'software')
    url.searchParams.set('limit', '30')
    const payload = (await cachedJobSource(`remotive:${url.searchParams.toString()}`, 6 * 60 * 60_000, async () => {
      const response = await fetchImpl(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
        signal: AbortSignal.timeout(5_000),
      })
      if (!response.ok) throw new Error(`remotive ${response.status}`)
      return response.json()
    })) as {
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
      const location = String(job.candidate_required_location || 'Remote').trim() || 'Remote'
      if (search?.countryCode === 'IN') {
        const ok =
          !location ||
          /^(remote|worldwide|anywhere|global)$/i.test(location) ||
          INDIA_PLACE.test(location) ||
          /\basia\b|\bapac\b/i.test(location)
        if (!ok) continue
      }
      out.push({
        title,
        company: String(job.company_name || 'Company').trim(),
        location,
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
