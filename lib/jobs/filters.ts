export const JOB_PAGE_SIZE = 12

export const WORKPLACES = ['any', 'remote', 'hybrid', 'onsite'] as const
export const JOB_TYPES = ['any', 'full_time', 'part_time', 'contract', 'internship'] as const
export const EXPERIENCE_LEVELS = ['any', 'entry', 'mid', 'senior'] as const
export const POSTED_WITHIN = ['any', '1', '7', '14', '30'] as const

export type Workplace = (typeof WORKPLACES)[number]
export type JobType = (typeof JOB_TYPES)[number]
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]
export type PostedWithin = (typeof POSTED_WITHIN)[number]
export type JobSource = 'adzuna' | 'jobicy' | 'jooble'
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
}

export interface JobSearchEnv {
  adzunaAppId: string
  adzunaApiKey: string
  adzunaApiUrl: string
  adzunaCountry: string
  jobicyApiUrl: string
}

const SENIOR = /\b(senior|sr\.?|lead|principal|staff|director|head)\b/i
const ENTRY = /\b(junior|jr\.?|entry|graduate|intern|internship|associate)\b/i
const MID = /\b(mid[-\s]?level|intermediate)\b/i
const YEARS_EXPERIENCE = /\b(\d+)\s*\+?\s*(?:years?|yrs?)\b/i
const NON_LISTING =
  /\b(guide|round[- ]?up|playlist|how\s+to|top\s+\d+|best\s+\d+|blog|article|newsletter|webinar|podcast|tips?|career\s+advice)\b/i
const NON_LISTING_HOST =
  /youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|linkedin\.com\/pulse|medium\.com|substack\.com/i

export function countryCode(value: string | undefined): string {
  const code = (value || 'in').trim().toLowerCase()
  return /^[a-z]{2}$/.test(code) ? code : 'in'
}

export function jobSearchEnvFromProcess(env: NodeJS.ProcessEnv = process.env): JobSearchEnv {
  return {
    adzunaAppId: env.ADZUNA_APP_ID?.trim() || '',
    adzunaApiKey: env.ADZUNA_API_KEY?.trim() || '',
    adzunaApiUrl: env.ADZUNA_API_URL?.trim() || 'https://api.adzuna.com/v1/api',
    adzunaCountry: countryCode(env.ADZUNA_COUNTRY),
    jobicyApiUrl: env.JOBICY_API_URL?.trim() || 'https://jobicy.com/api/v2/remote-jobs',
  }
}

export function adzunaConfigured(env: JobSearchEnv): boolean {
  return Boolean(env.adzunaAppId && env.adzunaApiKey)
}

export function postedWithinDays(value: PostedWithin): number | null {
  if (value === 'any') return null
  return Number(value)
}

export function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Remove markdown markers so job cards show readable plain text. */
export function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/^>\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\[\.{0,3}\]/g, ' ')
    .replace(/#{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanListingText(value: string): string {
  return stripMarkdown(stripHtml(value))
}

export function looksLikeJobListing(input: { title: string; url: string; description?: string }): boolean {
  const url = input.url || ''
  if (!url || NON_LISTING_HOST.test(url)) return false
  const haystack = `${input.title} ${url} ${input.description || ''}`
  if (NON_LISTING.test(haystack)) return false
  if (/\/(blog|guides?|articles?|videos?|playlist)\b/i.test(url)) return false
  return true
}

export function isSeniorOrExperiencedRole(text: string): boolean {
  if (SENIOR.test(text) || /\b(vp|vice president|head of)\b/i.test(text)) return true
  const years = text.match(YEARS_EXPERIENCE)
  if (years && Number(years[1]) >= 3) return true
  return false
}

/** Drop senior / multi-year roles for under-18 users and internship searches. */
export function shouldDropForYouthOrInternship(
  input: { title: string; description?: string; jobType?: string | null },
  options: { age?: number | null; kind?: 'job' | 'internship'; experience?: ExperienceLevel }
): boolean {
  const preferEntry =
    options.kind === 'internship' ||
    (options.age != null && options.age < 18) ||
    options.experience === 'entry'
  if (!preferEntry) return false
  return isSeniorOrExperiencedRole(`${input.title} ${input.description || ''} ${input.jobType || ''}`)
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
  if (filters.experience === 'entry') url.searchParams.set('level', 'entry')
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
