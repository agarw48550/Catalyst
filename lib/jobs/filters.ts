import { looksLikeUnsafeOrNonListing } from './listing-text'

export {
  cleanListingText,
  looksLikeUnsafeOrNonListing,
  redactContactDetails,
  stripHtml,
} from './listing-text'

export const JOB_PAGE_SIZE = 12

export const WORKPLACES = ['any', 'remote', 'hybrid', 'onsite'] as const
export const JOB_TYPES = ['any', 'full_time', 'part_time', 'contract', 'internship'] as const
export const EXPERIENCE_LEVELS = ['any', 'entry', 'mid', 'senior'] as const
export const POSTED_WITHIN = ['any', '1', '7', '14', '30'] as const

export type Workplace = (typeof WORKPLACES)[number]
export type JobType = (typeof JOB_TYPES)[number]
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]
export type PostedWithin = (typeof POSTED_WITHIN)[number]
export type JobSource = 'adzuna' | 'jobicy' | 'jooble' | 'web'
export type JobSearchNotice = 'remote_only' | 'needs_adzuna' | 'mixed' | 'error' | null

export interface JobSearchFilters {
  query: string
  location: string
  workplace: Workplace
  jobType: JobType
  experience: ExperienceLevel
  salaryMin: number | null
  salaryMax: number | null
  postedWithin: PostedWithin
  page: number
}

export interface JobListing {
  id: string
  title: string
  company: string
  location: string
  description: string
  salary: string | null
  salaryAmount: number | null
  postedDate: string | null
  url: string
  workplace: Exclude<Workplace, 'any'> | 'unspecified'
  jobType: string | null
  level: string | null
  source: JobSource
  linkUnverified?: boolean
}

export interface JobSearchEnv {
  adzunaAppId: string
  adzunaApiKey: string
  adzunaApiUrl: string
  adzunaCountry: string
  jobicyApiUrl: string
  joobleApiKey: string
  joobleApiUrl: string
  /** Country-specific Jooble keys. A key only works on the Jooble site that issued it. */
  joobleApiKeys?: Partial<Record<string, string>>
}

const SENIOR = /\b(senior|sr\.?|lead|principal|staff|director|head)\b/i
const ENTRY = /\b(junior|jr\.?|entry|graduate|intern|internship|associate)\b/i
const MID = /\b(mid[-\s]?level|intermediate)\b/i
const YEARS_EXPERIENCE = /\b(\d+)\s*\+?\s*(?:years?|yrs?)\b/i
/** "7 to 8 yrs", "7-8 years", "5+ years" */
const YEARS_RANGE_EXPERIENCE =
  /\b(\d+)\s*(?:\+|to|[-–])\s*(\d+)?\s*(?:years?|yrs?)\b/i

/** University / degree gates that don't fit secondary-school students. */
const UNDER18_DEGREE_OR_UNI =
  /\b(?:bachelor'?s?|ba\/?bs|b\.?\s*sc|b\.?\s*eng|undergraduate|university student|enrolled in (?:a )?(?:university|college)|must be (?:a )?(?:university|college) student|pursuing (?:a )?(?:degree|bachelor)|degree (?:required|preferred)|final[-\s]?year|penultimate(?:[-\s]?year)?|graduating (?:class|year)|masters?\b|mba\b)/i

/** Long paid placements that read as gap-year / full-time programmes. */
const UNDER18_LONG_DURATION =
  /\b(?:(?:6|7|8|9|10|11|12)\s*[-–]?\s*(?:12\s*)?(?:months?|mos?)|year[-\s]?long|12[-\s]?month|one[-\s]?year(?:\s+internship)?|full[-\s]?time intern(?:ship)?(?:\s+for)?\s+(?:6|7|8|9|10|11|12)\s*months?)/i

/** Signals that a listing is actually school-friendly (prefer / keep). */
const UNDER18_FRIENDLY =
  /\b(?:high[-\s]?school|secondary school|jc\b|junior college|ib student|work[-\s]?shadow(?:ing)?|job[-\s]?shadow(?:ing)?|work attachment|school holiday|moe\s*ecg|1\s*[-–]\s*8\s*weeks?|(?:1|2|3|4|5|6|7|8)\s*[-–]?\s*weeks?|part[-\s]?time intern)/i

export function countryCode(value: string | undefined): string {
  const code = (value || 'in').trim().toLowerCase()
  return /^[a-z]{2}$/.test(code) ? code : 'in'
}

/** Map a free-text poll location to an Adzuna country code when possible. */
export function adzunaCountryFromLocation(location: string | undefined): string | null {
  const value = (location || '').trim().toLowerCase()
  if (!value || /\bremote\b/.test(value)) return null
  if (
    /\bsingapore\b|\bsg\b|\b(?:jurong|tampines|woodlands|bedok|yishun|clementi|one[\s-]?north|changi|orchard|raffles place|marina bay)\b/.test(
      value
    )
  ) {
    return 'sg'
  }
  if (
    /\b(india|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|bhubaneswar|bhubaneshwar|cuttack|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|gujarat|rajasthan|thane|navi\s*mumbai|surat|vadodara|visakhapatnam|chandigarh)\b/.test(
      value
    )
  ) {
    return 'in'
  }
  if (/\b(uk|united kingdom|london|england|scotland|wales)\b/.test(value)) return 'gb'
  if (/\b(usa|u\.s\.|united states|new york|san francisco|seattle|austin|chicago)\b/.test(value)) {
    return 'us'
  }
  if (/\b(canada|toronto|vancouver)\b/.test(value)) return 'ca'
  if (/\b(australia|sydney|melbourne)\b/.test(value)) return 'au'
  if (/\b(germany|berlin)\b/.test(value)) return 'de'
  if (/\b(france|paris)\b/.test(value)) return 'fr'
  if (/\b(netherlands|amsterdam)\b/.test(value)) return 'nl'
  return null
}

export function jobSearchEnvFromProcess(env: NodeJS.ProcessEnv = process.env): JobSearchEnv {
  return {
    adzunaAppId: env.ADZUNA_APP_ID?.trim() || '',
    adzunaApiKey: env.ADZUNA_API_KEY?.trim() || '',
    adzunaApiUrl: env.ADZUNA_API_URL?.trim() || 'https://api.adzuna.com/v1/api',
    adzunaCountry: countryCode(env.ADZUNA_COUNTRY),
    jobicyApiUrl: env.JOBICY_API_URL?.trim() || 'https://jobicy.com/api/v2/remote-jobs',
    joobleApiKey: env.JOOBLE_API_KEY?.trim() || '',
    joobleApiUrl: env.JOOBLE_API_URL?.trim() || 'https://jooble.org/api',
    joobleApiKeys: {
      sg: env.JOOBLE_API_KEY_SG?.trim() || '',
      my: env.JOOBLE_API_KEY_MY?.trim() || '',
      id: env.JOOBLE_API_KEY_ID?.trim() || '',
      ph: env.JOOBLE_API_KEY_PH?.trim() || '',
      in: env.JOOBLE_API_KEY_IN?.trim() || '',
      th: env.JOOBLE_API_KEY_TH?.trim() || '',
      vn: env.JOOBLE_API_KEY_VN?.trim() || '',
      gb: env.JOOBLE_API_KEY_GB?.trim() || env.JOOBLE_API_KEY_UK?.trim() || '',
      us: env.JOOBLE_API_KEY_US?.trim() || '',
    },
  }
}

const JOOBLE_HOST: Record<string, string> = {
  us: 'https://jooble.org/api',
  gb: 'https://uk.jooble.org/api',
  sg: 'https://sg.jooble.org/api',
  my: 'https://my.jooble.org/api',
  id: 'https://id.jooble.org/api',
  ph: 'https://ph.jooble.org/api',
  in: 'https://in.jooble.org/api',
  th: 'https://th.jooble.org/api',
  vn: 'https://vn.jooble.org/api',
}

/** Jooble keys are issued per country site. Returns null when that country has no key. */
export function joobleEndpointForLocation(
  location: string | undefined,
  env: JobSearchEnv
): { apiUrl: string; apiKey: string; country: string } | null {
  const mapped = adzunaCountryFromLocation(location)
  const fromText = (location || '').toLowerCase()
  let country = mapped
  if (!country) {
    if (/\bmalaysia\b|\bkuala\s*lumpur\b|\bpenang\b|\bjohor\b|\bselangor\b/.test(fromText)) country = 'my'
    else if (/\bindonesia\b|\bjakarta\b|\bbandung\b|\bsurabaya\b|\bbali\b/.test(fromText)) country = 'id'
    else if (/\bphilippines\b|\bmanila\b|\bmakati\b|\btaguig\b|\bcebu\b/.test(fromText)) country = 'ph'
    else if (/\bthailand\b|\bbangkok\b/.test(fromText)) country = 'th'
    else if (/\bvietnam\b|\bho\s*chi\s*minh\b|\bhanoi\b|\bsaigon\b/.test(fromText)) country = 'vn'
  }
  if (!country) {
    // Keep the historical default host when the search has no country.
    if (env.joobleApiKey) {
      return { apiUrl: env.joobleApiUrl, apiKey: env.joobleApiKey, country: 'us' }
    }
    return null
  }
  const specific = env.joobleApiKeys?.[country]?.trim() || ''
  const genericCountry = joobleCountryFromUrl(env.joobleApiUrl)
  const generic = genericCountry === country ? env.joobleApiKey : ''
  const apiKey = specific || generic
  if (!apiKey) return null
  return {
    apiUrl: JOOBLE_HOST[country] || env.joobleApiUrl,
    apiKey,
    country,
  }
}

function joobleCountryFromUrl(apiUrl: string): string {
  try {
    const host = new URL(apiUrl).hostname.toLowerCase()
    if (host === 'jooble.org' || host === 'www.jooble.org') return 'us'
    const match = host.match(/^([a-z]{2})\.jooble\.org$/)
    if (!match) return ''
    return match[1] === 'uk' ? 'gb' : match[1]
  } catch {
    return ''
  }
}

export function adzunaConfigured(env: JobSearchEnv): boolean {
  return Boolean(env.adzunaAppId && env.adzunaApiKey)
}

export function joobleConfigured(env: JobSearchEnv): boolean {
  if (env.joobleApiKey) return true
  return Object.values(env.joobleApiKeys || {}).some((key) => Boolean(key && key.trim()))
}

export function postedWithinDays(value: PostedWithin): number | null {
  if (value === 'any') return null
  return Number(value)
}

export function looksLikeJobListing(input: { title: string; url: string; description?: string }): boolean {
  if (!input.url) return false
  if (looksLikeUnsafeOrNonListing(input)) return false
  if (/youtube\.com|youtu\.be|vimeo\.com|medium\.com|substack\.com/i.test(input.url)) return false
  return true
}

/** Lowest years-of-experience requirement found in listing text, or null. */
export function minYearsExperienceRequired(text: string): number | null {
  let min: number | null = null
  const range = text.match(YEARS_RANGE_EXPERIENCE)
  if (range) {
    const a = Number(range[1])
    const b = range[2] ? Number(range[2]) : a
    if (Number.isFinite(a)) min = Math.min(a, Number.isFinite(b) ? b : a)
  }
  for (const match of text.matchAll(/\b(\d+)\s*\+?\s*(?:years?|yrs?)\b/gi)) {
    const n = Number(match[1])
    if (!Number.isFinite(n)) continue
    min = min == null ? n : Math.min(min, n)
  }
  return min
}

export function isSeniorOrExperiencedRole(text: string): boolean {
  if (SENIOR.test(text) || /\b(vp|vice president|head of)\b/i.test(text)) return true
  const years = minYearsExperienceRequired(text)
  if (years != null && years >= 3) return true
  return false
}

/** Entry / early-career adults should not see 5+ year gated roles. */
export function requiresTooMuchExperienceForEntry(text: string, minYears = 5): boolean {
  const years = minYearsExperienceRequired(text)
  return years != null && years >= minYears
}

export function listingLooksUnder18Friendly(text: string): boolean {
  return UNDER18_FRIENDLY.test(text)
}

export function listingLooksUnder18Blocked(text: string): boolean {
  if (listingLooksUnder18Friendly(text)) {
    // Friendly signals win over generic "degree preferred" noise in the same blurb.
    if (!UNDER18_LONG_DURATION.test(text) && !/\bfinal[-\s]?year|penultimate/i.test(text)) {
      return false
    }
  }
  return UNDER18_DEGREE_OR_UNI.test(text) || UNDER18_LONG_DURATION.test(text)
}

/** Drop senior / multi-year / uni-gated roles for under-18, internship, and early-career adults. */
export function shouldDropForYouthOrInternship(
  input: { title: string; description?: string; jobType?: string | null },
  options: { age?: number | null; kind?: 'job' | 'internship'; experience?: ExperienceLevel }
): boolean {
  const text = `${input.title} ${input.description || ''} ${input.jobType || ''}`
  const under18 = options.age != null && options.age < 18
  const earlyCareerAdult =
    options.age != null && options.age >= 18 && options.age <= 25
  const preferEntry =
    options.kind === 'internship' ||
    under18 ||
    options.experience === 'entry' ||
    (earlyCareerAdult && (options.experience === 'any' || options.experience == null))
  if (!preferEntry && !earlyCareerAdult) return false
  if (preferEntry && isSeniorOrExperiencedRole(text)) return true
  if ((preferEntry || earlyCareerAdult) && requiresTooMuchExperienceForEntry(text, 5)) return true
  if (under18 && listingLooksUnder18Blocked(text)) return true
  return false
}

/** Soft rank boost for short / shadowing / holiday placements (under-18 search). */
export function under18ListingScore(text: string): number {
  let score = 0
  if (listingLooksUnder18Friendly(text)) score += 3
  if (/\b(?:june|nov(?:ember)?|dec(?:ember)?|school holiday|june holiday)\b/i.test(text)) score += 1
  if (listingLooksUnder18Blocked(text)) score -= 4
  return score
}

export function parseSalaryAmount(value: string | null | undefined): number | null {
  if (!value) return null
  if (!/(₹|\$|£|€|\brs\.?\b|\bsalary\b|\bpay\b|\blakh\b|\blac\b|\d\s*k\b)/i.test(value)) return null
  const match = value.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|lakh|lac|l)?/i)
  if (!match) return null
  let amount = Number(match[1])
  const unit = (match[2] || '').toLowerCase()
  if (unit === 'k') amount *= 1000
  if (unit === 'l' || unit === 'lac' || unit === 'lakh') amount *= 100000
  if (/month/i.test(value)) amount *= 12
  if (!Number.isFinite(amount) || amount <= 0) return null
  return Math.round(amount)
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function parseMoney(value: string | undefined): number | null {
  if (!value?.trim()) return null
  const amount = Number(value.replace(/,/g, '').trim())
  if (!Number.isFinite(amount) || amount < 0) return null
  return Math.round(amount)
}

export function parseJobSearchFilters(
  input: Record<string, string | undefined>
): { ok: true; filters: JobSearchFilters } | { ok: false; error: string } {
  const query = (input.query || input.q || '').trim()
  if (query.length < 2) {
    return { ok: false, error: 'Enter a role or a few keywords.' }
  }
  if (query.length > 120) {
    return { ok: false, error: 'Search text is too long.' }
  }

  let salaryMin = parseMoney(input.salaryMin)
  let salaryMax = parseMoney(input.salaryMax)
  if (salaryMin != null && salaryMax != null && salaryMin > salaryMax) {
    const swap = salaryMin
    salaryMin = salaryMax
    salaryMax = swap
  }

  const page = Math.min(20, Math.max(1, Number.parseInt(input.page || '1', 10) || 1))

  return {
    ok: true,
    filters: {
      query,
      location: (input.location || '').trim().slice(0, 80),
      workplace: oneOf(input.workplace, WORKPLACES, 'any'),
      jobType: oneOf(input.jobType, JOB_TYPES, 'any'),
      experience: oneOf(input.experience, EXPERIENCE_LEVELS, 'any'),
      salaryMin,
      salaryMax,
      postedWithin: oneOf(input.postedWithin, POSTED_WITHIN, 'any'),
      page,
    },
  }
}

export function buildKeywordQuery(filters: JobSearchFilters): string {
  const parts = [filters.query.trim()]
  if (filters.workplace === 'remote') parts.push('remote')
  if (filters.workplace === 'hybrid') parts.push('hybrid')
  if (filters.workplace === 'onsite') parts.push('on-site')
  if (filters.experience === 'entry') parts.push('junior')
  if (filters.experience === 'mid') parts.push('mid-level')
  if (filters.experience === 'senior') parts.push('senior')
  if (filters.jobType === 'internship') parts.push('internship')
  return parts.join(' ')
}

export function inferWorkplace(text: string): JobListing['workplace'] {
  if (/\bhybrid\b/i.test(text)) return 'hybrid'
  if (/\b(remote|work from home|wfh)\b/i.test(text)) return 'remote'
  if (/\b(on-?site|in[- ]office|in person)\b/i.test(text)) return 'onsite'
  return 'unspecified'
}

export function mapJobicyGeo(location: string): string | null {
  const value = location.trim().toLowerCase()
  if (!value) return null
  if (/\b(anywhere|worldwide|global|remote)\b/.test(value)) return 'anywhere'
  if (
    /\b(india|bhubaneswar|bhubaneshwar|cuttack|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore)\b/.test(
      value
    )
  ) {
    return 'india'
  }
  if (/\bsingapore\b|\bsg\b/.test(value)) return 'singapore'
  if (/\b(uk|united kingdom|london|england)\b/.test(value)) return 'uk'
  if (/\b(usa|u\.s\.|united states|new york|san francisco)\b/.test(value)) return 'usa'
  if (/\b(canada|toronto)\b/.test(value)) return 'canada'
  if (/\b(germany|berlin)\b/.test(value)) return 'germany'
  if (/\b(europe|eu)\b/.test(value)) return 'europe'
  return null
}

export function buildAdzunaUrl(filters: JobSearchFilters, env: JobSearchEnv): string {
  const root = env.adzunaApiUrl.replace(/\/+$/, '')
  const url = new URL(`${root}/jobs/${countryCode(env.adzunaCountry)}/search/${filters.page}`)
  url.searchParams.set('app_id', env.adzunaAppId)
  url.searchParams.set('app_key', env.adzunaApiKey)
  url.searchParams.set('results_per_page', '50')
  url.searchParams.set('what', buildKeywordQuery(filters))
  url.searchParams.set('content-type', 'application/json')
  if (filters.location) url.searchParams.set('where', filters.location)
  if (filters.salaryMin != null) url.searchParams.set('salary_min', String(filters.salaryMin))
  if (filters.salaryMax != null) url.searchParams.set('salary_max', String(filters.salaryMax))
  const days = postedWithinDays(filters.postedWithin)
  if (days) url.searchParams.set('max_days_old', String(days))
  if (filters.jobType === 'full_time') url.searchParams.set('full_time', '1')
  if (filters.jobType === 'part_time') url.searchParams.set('part_time', '1')
  if (filters.jobType === 'contract') url.searchParams.set('contract', '1')
  return url.toString()
}

export function buildJobicyUrl(filters: JobSearchFilters, env: JobSearchEnv): string {
  const url = new URL(env.jobicyApiUrl)
  url.searchParams.set('count', '100')
  const geo = mapJobicyGeo(filters.location)
  if (geo) url.searchParams.set('geo', geo)
  if (filters.experience === 'senior') url.searchParams.set('level', 'senior')
  // Jobicy expects "entry-level", not "entry".
  if (filters.experience === 'entry') url.searchParams.set('level', 'entry-level')
  return url.toString()
}

const INDIAN_PLACE =
  /\b(india|bhubaneswar|bhubaneshwar|cuttack|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore)\b/i

function isIndiaQuery(location: string): boolean {
  const query = location.trim().toLowerCase()
  return !query || INDIAN_PLACE.test(query)
}

function locationMatches(job: JobListing, filters: JobSearchFilters): boolean {
  const query = filters.location.trim().toLowerCase()
  if (!query) return true
  const loc = job.location.toLowerCase()
  if (loc.includes(query) || query.includes(loc)) return true
  if (isIndiaQuery(query) && INDIAN_PLACE.test(loc)) return true
  // Jobicy's India geo returns APAC listings, not only the word "India".
  if (isIndiaQuery(query) && /\b(apac|asia|asia pacific)\b/.test(loc)) return true
  const broad = /\b(anywhere|worldwide|global|remote)\b/.test(loc)
  return broad && (filters.workplace === 'remote' || filters.workplace === 'any')
}

function keywordMatches(job: JobListing, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word.length >= 2)
  if (words.length === 0) return true
  const title = job.title.toLowerCase()
  const heading = `${title} ${job.company}`.toLowerCase()
  if (words.every((word) => heading.includes(word))) return true
  if (words.length === 1) return title.includes(words[0])
  return `${heading} ${job.description}`.toLowerCase().includes(words.join(' '))
}

function jobTypeMatches(job: JobListing, jobType: JobType): boolean {
  if (jobType === 'any' || !job.jobType) return true
  const value = job.jobType.toLowerCase()
  if (jobType === 'full_time') return /full/.test(value) && !/part/.test(value)
  if (jobType === 'part_time') return /part/.test(value)
  if (jobType === 'contract') return /contract|freelance|temporary/.test(value)
  return /intern/.test(value)
}

function experienceDecision(job: JobListing, level: ExperienceLevel): 'keep' | 'drop' {
  if (level === 'any') return 'keep'
  const text = `${job.title} ${job.level ?? ''}`
  const senior = SENIOR.test(text)
  const entry = ENTRY.test(text)
  const mid = MID.test(text)
  if (level === 'senior' && (entry || mid) && !senior) return 'drop'
  if (level === 'entry' && (senior || mid) && !entry) return 'drop'
  if (level === 'mid' && (senior || entry) && !mid) return 'drop'
  return 'keep'
}

function withinPostedWindow(job: JobListing, filters: JobSearchFilters, now: number): boolean {
  const days = postedWithinDays(filters.postedWithin)
  if (!days || !job.postedDate) return true
  const posted = Date.parse(job.postedDate)
  if (Number.isNaN(posted)) return true
  return now - posted <= days * 24 * 60 * 60 * 1000
}

function withinSalary(job: JobListing, filters: JobSearchFilters): boolean {
  if (filters.salaryMin == null && filters.salaryMax == null) return true
  if (job.salaryAmount == null) return true
  if (filters.salaryMin != null && job.salaryAmount < filters.salaryMin) return false
  if (filters.salaryMax != null && job.salaryAmount > filters.salaryMax) return false
  return true
}

function workplaceMatches(job: JobListing, workplace: Workplace): boolean {
  if (workplace === 'any') return true
  if (workplace === 'remote') return job.workplace === 'remote'
  if (workplace === 'hybrid') return job.workplace === 'hybrid' || job.workplace === 'unspecified'
  return job.workplace === 'onsite' || job.workplace === 'unspecified'
}

export function applyListingFilters(
  jobs: JobListing[],
  filters: JobSearchFilters,
  now = Date.now()
): JobListing[] {
  return jobs.filter(
    (job) =>
      keywordMatches(job, filters.query) &&
      locationMatches(job, filters) &&
      workplaceMatches(job, filters.workplace) &&
      jobTypeMatches(job, filters.jobType) &&
      experienceDecision(job, filters.experience) === 'keep' &&
      !distantSeniorListing(job, filters) &&
      withinPostedWindow(job, filters, now) &&
      withinSalary(job, filters)
  )
}

export function dedupeListings(jobs: JobListing[]): JobListing[] {
  const seen = new Set<string>()
  const unique: JobListing[] = []
  for (const job of jobs) {
    const key = (job.url || `${job.title}|${job.company}`).trim().toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(job)
  }
  return unique
}

function prefersIndiaListings(filters: JobSearchFilters): boolean {
  return isIndiaQuery(filters.location)
}

function indiaListingBoost(job: JobListing): number {
  return INDIAN_PLACE.test(job.location) ? 1 : 0
}

function distantSeniorListing(job: JobListing, filters: JobSearchFilters): boolean {
  if (!prefersIndiaListings(filters)) return false
  if (filters.experience === 'senior' || filters.experience === 'mid') return false
  const distant =
    /\b(usa|u\.s\.|united states|uk|united kingdom|europe|eu|germany|canada|ireland|netherlands|france|spain|australia)\b/i.test(
      job.location
    ) || /\b(us|eu|emea)\b/i.test(job.location)
  const senior = SENIOR.test(job.title) || /\b(vp|vice president|director|head of)\b/i.test(job.title)
  return distant && senior
}

export function sortListings(jobs: JobListing[], filters?: JobSearchFilters): JobListing[] {
  const indiaPreferred = filters ? prefersIndiaListings(filters) : false
  return [...jobs].sort((a, b) => {
    if (indiaPreferred) {
      const indiaDelta = indiaListingBoost(b) - indiaListingBoost(a)
      if (indiaDelta !== 0) return indiaDelta
    }
    if (filters) {
      const distantDelta = Number(distantSeniorListing(a, filters)) - Number(distantSeniorListing(b, filters))
      if (distantDelta !== 0) return distantDelta
      if (indiaPreferred && filters.experience !== 'senior' && filters.experience !== 'mid') {
        const seniorDelta = Number(SENIOR.test(a.title)) - Number(SENIOR.test(b.title))
        if (seniorDelta !== 0) return seniorDelta
      }
    }
    const aTime = a.postedDate ? Date.parse(a.postedDate) : 0
    const bTime = b.postedDate ? Date.parse(b.postedDate) : 0
    return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime)
  })
}

export function assembleJobPage(
  jobs: JobListing[],
  filters: JobSearchFilters,
  options: { adzunaPaged?: boolean; adzunaPageFull?: boolean; now?: number } = {}
): { jobs: JobListing[]; hasMore: boolean } {
  const filtered = sortListings(
    applyListingFilters(dedupeListings(jobs), filters, options.now),
    filters
  )
  const start = (filters.page - 1) * JOB_PAGE_SIZE
  const pageJobs = filtered.slice(start, start + JOB_PAGE_SIZE)
  return {
    jobs: pageJobs,
    hasMore: start + JOB_PAGE_SIZE < filtered.length,
  }
}
