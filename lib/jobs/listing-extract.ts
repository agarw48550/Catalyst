import {
  cleanListingText,
  isBoardHomepageUrl,
  isDedicatedJobPostingUrl,
  isSearchIndexUrl,
  stripHtml,
} from './listing-text'
import { isJobBoardName } from './company-from-title'

export type ExtractSource = 'jsonld' | 'og' | 'snippet' | 'readability' | 'title'

export interface ExtractedListing {
  title?: string
  company?: string
  /** Real employer host from hiringOrganization URL — never invented from title. */
  companyDomain?: string
  location?: string
  /** Location came from schema.org jobLocation (trusted). */
  locationFromJsonLd?: boolean
  description: string
  remote: boolean | null
  datePosted?: string
  validThrough?: string
  salary?: string
  source: ExtractSource
  closed?: boolean
}

export interface ExtractListingOptions {
  /** Search-provider snippet (preferred over wall HTML). */
  snippet?: string
  /** Listing title fallback when description is empty. */
  title?: string
}

const REMOTE_HINT =
  /\b(remote|work[\s-]?from[\s-]?home|wfh|telecommute|anywhere|distributed|fully remote)\b/i

const HYBRID_ONSITE_HINT =
  /\b(?:hybrid|on[\s-]?site|in[\s-]?office|in[\s-]?person|office[\s-]?based|at\s+our\s+(?:office|hq|headquarters))\b/i

const AGGREGATOR_TITLE =
  /\b(?:jobs|internships)\b\s*[—\-|:].+\|\s*[A-Za-z][\w .-]{1,40}\s*$/i

const AGGREGATOR_HOST_EXTRA =
  /(?:^|\.)(?:jobfound|nodesk|internearn|weworkremotely|remoteok|remotive|workingnomads|flexjobs|remote\.co)\b/i

const CLOSED_HINT =
  /\b(?:no longer accepting(?:\s+applications)?|this position is already closed|position has been filled|job has been closed|no longer available|applications?\s+closed|applications? (?:are|have been) closed|listing has expired|this job has expired|job posting has expired|\bexpired\b|this vacancy has closed|posting is closed|role has been filled|no longer open)\b/i

const AUTH_WALL_HINT =
  /\b(?:sign in|log in|login|join now|register|create (?:an )?account|are you a jobseeker or an employer|get jora app|be among the first \d+ applicants|sign in to access|user agreement|privacy policy)\b/i

/** Page chrome phrases — match the phrase only (do not eat the next sentence). */
const PAGE_CHROME_PATTERNS: RegExp[] = [
  /\bSign in to tailor your resume\b/gi,
  /\b\d+\s+Visits\s*\|\s*\d+\s+Applicants\b/gi,
  /\bRegister or Login to apply\b/gi,
  /\b\d+[dhwmy]\s+ago(?:,?\s*from\s+[A-Za-z0-9]+)?/gi,
  /\b\d+\s+(?:year|yr|month|mo|week|wk|day)s?\s+ago\b/gi,
  /\bView or apply(?: for(?: this)? job)?\b/gi,
  /\bfrom Prosple\b/gi,
  /\bHome\s+(?:Internship|Apprenticeship|Graduate(?:\s+job)?|Companies|Jobs|Work)\b(?:\s+(?:Internship|Apprenticeship|Graduate(?:\s+job)?|Companies|Jobs|Work|…|\.\.\.))*/gi,
  /\bWork\s*>\s*Internships?\s*>\s*/gi,
  /\bFrequently asked questions\b/gi,
  /\bJava Programming and Software Engineering Fundamentals\b/gi,
  /\bAn independent directory\b/gi,
  /\bEst\.\s*\d{4}\b/gi,
  /\bRefreshed hourly\b/gi,
  /\bSponsor Us\b/gi,
  /\bShare\b(?=\s*$|\s*\.)/gi,
  /\bPracticeFirms(?:Role)?\b/gi,
  /\bRole tracks?\b/gi,
  /\bLibraryQuestions?\b/gi,
  /\bLog\s*in\s*Sign\s*up\b/gi,
  /\b\d{2,}\s+Dashboard\b/gi,
]

const ATS_HOST =
  /(?:^|\.)(?:boards\.greenhouse\.io|jobs\.lever\.co|.*\.myworkdayjobs\.com|wd\d*\.myworkdayjobs\.com|mycareersfuture\.gov\.sg|jobs\.ashbyhq\.com|jobs\.smartrecruiters\.com|apply\.workable\.com|jobs\.jobvite\.com|himalayas\.app|arbeitnow\.com|remotive\.com|.*\.greenhouse\.io)\b/i

const AGGREGATOR_HOST =
  /(?:^|\.)(?:jobnewspost|jobs2careers|jobisjob|careerjet|jooble|neuvoo|adzuna|indeed|glassdoor|ziprecruiter|jora|iagora|prosple|talent\.com|simplyhired)\.(?:com|com\.au|sg|in)\b/i

/** Drop listings older than about 90 days. */
const STALE_MS = 1000 * 60 * 60 * 24 * 90

/** Places we trust without JSON-LD (cities, countries, regions). */
const KNOWN_PLACE =
  /\b(?:singapore|india|bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|bhubaneswar|bhubaneshwar|cuttack|remote|worldwide|global|anywhere|united states|usa|u\.s\.a?|united kingdom|uk|london|new york|san francisco|chicago|seattle|austin|toronto|vancouver|canada|australia|sydney|melbourne|berlin|germany|ireland|dublin|netherlands|amsterdam|france|paris|spain|madrid|uae|dubai|hong kong|tokyo|japan|seoul|korea|malaysia|kuala lumpur|indonesia|jakarta|philippines|manila|thailand|bangkok|vietnam|ho chi minh|taiwan|taipei|cape town|johannesburg|pretoria|durban|south africa)\b/i

/** Job categories / industries that must not be treated as locations. */
const LOCATION_CATEGORY =
  /^(?:graphic design|product design|ux design|ui design|software(?:\s+engineering)?|data(?:\s+science|\s+analytics)?|marketing|finance|sales|operations|human resources|hr|engineering|consulting|business(?:\s+development)?|customer success|information technology|it|computer science)$/i

const DUTY_HINT =
  /\b(?:responsib|duties|require|requirement|you will|you'll|you will be|must have|should have|qualifications?|experience with|looking for|support(?:ing)?|analy[sz]|design(?:ing)?|build(?:ing)?|develop(?:ing)?|manage|help(?:ing)?|work(?:ing)? (?:with|on|across)|internship (?:offer|role|program))\b/i

const MARKETING_HINT =
  /\b(?:build creative skills|employers actually pay|unlock your|transform your career|level up your|click here|subscribe now|learn more today|skills employers|you'?ll walk away with|ready to build skills|monthly internship allowance|we are a (?:leading|global|fast[- ]growing)|our mission is|join our (?:amazing|passionate) team|about (?:the )?company|founded in \d{4})\b/i

const FAQ_QUESTION =
  /\b(?:How long is the internship|What (?:is|are) the (?:role|hours|requirements)|When does (?:the|this) (?:internship|role) (?:start|end)|Is (?:the|this) (?:role|internship) paid)\b[:?.!\s·|]*/gi

const LINKEDIN_CRITERIA =
  /\b(?:Seniority level|Employment type|Job function|Industries)\b\s*[^.]*(?:[.!]|$)/gi

const BROKEN_REDACTION =
  /\b(?:email us at\b.*(?:\[email hidden\]|email subject:)|\[email hidden\]|email subject:)/i

const CHECKMARK_LIST = /[✔✓☑✅]|you will receive\s*:/i

const MONTH_INDEX: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
}

const ROLE_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'junior',
  'senior',
  'entry',
  'level',
  'role',
  'job',
  'jobs',
  'intern',
  'internship',
  'remote',
])

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function typeOf(node: Record<string, unknown>): string {
  const type = node['@type']
  if (Array.isArray(type)) return type.map(String).join(' ')
  return String(type || '')
}

function textField(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.map(textField).filter(Boolean).join(', ')
  const record = asRecord(value)
  if (!record) return ''
  return textField(record.name || record.addressLocality || record.addressRegion || record.addressCountry)
}

function locationFromJsonLd(node: Record<string, unknown>): { location: string; remote: boolean | null } {
  const locationType = String(node.jobLocationType || '')
  const remote = /TELECOMMUTE/i.test(locationType) ? true : null
  const jobLocation = node.jobLocation
  const locations = Array.isArray(jobLocation) ? jobLocation : jobLocation ? [jobLocation] : []
  const parts: string[] = []
  for (const entry of locations) {
    const record = asRecord(entry)
    if (!record) continue
    const address = asRecord(record.address) || record
    const city = textField(address.addressLocality)
    const region = textField(address.addressRegion)
    const country = textField(address.addressCountry)
    const label = [city, region, country].filter(Boolean).join(', ')
    if (label) parts.push(label)
    else {
      const name = textField(record.name)
      if (name) parts.push(name)
    }
  }
  return { location: parts.join(' · '), remote }
}

function salaryFromJsonLd(node: Record<string, unknown>): string | undefined {
  const base = asRecord(node.baseSalary)
  if (!base) return undefined
  const value = asRecord(base.value) || base
  const amount = value.value ?? value.minValue ?? value.maxValue
  const currency = textField(base.currency || value.currency)
  if (amount == null) return undefined
  return `${currency}${amount}`.trim()
}

function findJobPostingNodes(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) {
    return data.flatMap((item) => findJobPostingNodes(item))
  }
  const record = asRecord(data)
  if (!record) return []
  const found: Record<string, unknown>[] = []
  if (/\bJobPosting\b/i.test(typeOf(record))) found.push(record)
  if (Array.isArray(record['@graph'])) {
    found.push(...findJobPostingNodes(record['@graph']))
  }
  return found
}

export function stripMarkdownMedia(text: string): string {
  return text
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*]/g, ' ')
    .replace(/\/images\/[^\s)]+/gi, ' ')
}

/** True when page/snippet is dominated by auth / join walls. */
export function looksLikeAuthWall(text: string): boolean {
  if (!text) return false
  const plain = stripHtml(text).replace(/\s+/g, ' ').trim()
  if (!plain) return true
  const lower = plain.toLowerCase()
  const wallHits = (lower.match(AUTH_WALL_HINT) || []).length
  const wordCount = plain.split(/\s+/).filter(Boolean).length
  if (wallHits >= 3) return true
  if (wallHits >= 2 && wordCount < 80) return true
  if (
    /\bsign in\b/i.test(plain) &&
    /\b(?:jobseeker|employer|get jora app|user agreement|privacy policy|be among the first)\b/i.test(plain)
  ) {
    return true
  }
  // Wall text with almost no role prose
  if (wallHits >= 1 && wordCount < 40) return true
  return false
}

export function parseOpenGraphDescription(html: string): string {
  if (!html) return ''
  const patterns = [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
  ]
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (match?.[1]) return cleanListingText(match[1])
  }
  return ''
}

/** Prefer schema.org JobPosting JSON-LD when present in HTML or raw page text. */
export function parseJobPostingJsonLd(raw: string): ExtractedListing | null {
  if (!raw) return null
  const blocks: string[] = []
  for (const match of raw.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    blocks.push(match[1])
  }
  if (/\"@type\"\s*:\s*\"JobPosting\"/i.test(raw) && blocks.length === 0) {
    const start = raw.search(/\{[\s\S]*\"@type\"\s*:\s*\"JobPosting\"/i)
    if (start >= 0) {
      const slice = raw.slice(start)
      const end = slice.lastIndexOf('}')
      if (end > 0) blocks.push(slice.slice(0, end + 1))
    }
  }

  for (const block of blocks) {
    try {
      const data = JSON.parse(block.trim())
      const posting = findJobPostingNodes(data)[0]
      if (!posting) continue
      const { location, remote } = locationFromJsonLd(posting)
      const description = scoreAndKeepSentences(cleanListingText(String(posting.description || '')), 3)
      if (!description && !textField(posting.title)) continue
      const datePosted = textField(posting.datePosted) || undefined
      const validThrough =
        textField(posting.validThrough) ||
        deadlineIsoFromText(String(posting.description || ''), description) ||
        undefined
      const trustedLocation = location
        ? sanitizeLocationValue(location, { fromJsonLd: true })
        : ''
      return {
        title: textField(posting.title) || undefined,
        company:
          textField(asRecord(posting.hiringOrganization)?.name) ||
          (typeof posting.hiringOrganization === 'string'
            ? posting.hiringOrganization.trim()
            : '') ||
          undefined,
        location: trustedLocation || undefined,
        locationFromJsonLd: Boolean(trustedLocation),
        description,
        remote: remote ?? (REMOTE_HINT.test(`${location} ${description}`) ? true : null),
        datePosted,
        validThrough,
        salary: salaryFromJsonLd(posting),
        source: 'jsonld',
        closed: isClosedOrStaleListing({
          description: `${String(posting.description || '')} ${description}`,
          datePosted,
          validThrough,
        }),
      }
    } catch {
      // try next block
    }
  }
  return null
}

function isChromeSentence(sentence: string): boolean {
  return (
    /\bsign in to tailor\b/i.test(sentence) ||
    /\b\d+\s+visits\s*\|/i.test(sentence) ||
    /\bregister or login to apply\b/i.test(sentence) ||
    /\bfrequently asked questions\b/i.test(sentence) ||
    /\bjava programming and software engineering fundamentals\b/i.test(sentence) ||
    /\bhome\s+(?:internship|apprenticeship|graduate)\b/i.test(sentence) ||
    /\bwork\s*>\s*internships?\b/i.test(sentence) ||
    /\b\d+[dhwmy]\s+ago\b/i.test(sentence) ||
    /\b\d+\s+(?:year|yr|month|mo|week|wk|day)s?\s+ago\b/i.test(sentence) ||
    /\bfrom prosple\b/i.test(sentence) ||
    /\bview or apply(?: for(?: this)? job)?\b/i.test(sentence) ||
    /\bindependent directory\b/i.test(sentence) ||
    /\brefreshed hourly\b/i.test(sentence) ||
    /\bsponsor us\b/i.test(sentence) ||
    /\bdashboard\s*practice/i.test(sentence) ||
    /\blog\s*in\s*sign\s*up\b/i.test(sentence) ||
    /\b(?:seniority level|employment type|job function|industries)\b/i.test(sentence) ||
    BROKEN_REDACTION.test(sentence) ||
    /^(?:apply on stripe\.?)$/i.test(sentence.trim()) ||
    AUTH_WALL_HINT.test(sentence)
  )
}

function hasVerb(sentence: string): boolean {
  return /\b(?:is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|can|could|should|may|might|must|need|needs|work|works|working|join|joins|joining|build|builds|building|design|designs|designing|analyze|analyse|analyzing|analysing|support|supports|supporting|manage|managing|lead|leading|develop|developing|create|creating|help|helps|helping|offer|offers|offering|seek|seeking|looking|require|requires|requiring|provide|provides|providing|model|models|modeling|modelling|ship|ships|shipping|grow|grows|growing)\b/i.test(
    sentence
  )
}

function camelCaseRunOnScore(sentence: string): number {
  const runs = sentence.match(/[A-Z][a-z]+[A-Z][A-Za-z]+/g) || []
  return runs.length
}

/** Slug-like scraped titles: "data analyst internship remote usa jobs $20 an hour…" */
export function isSlugLikeSentence(sentence: string): boolean {
  const text = sentence.trim()
  if (!text) return true
  if (CHECKMARK_LIST.test(text)) return true
  // Starts lowercase and looks like a URL slug / SERP title
  if (/^[a-z0-9]/.test(text)) {
    const words = text.split(/\s+/)
    if (words.length >= 4 && !/[.!?]$/.test(text) && /\$\d|\b(?:jobs?|hour|remote|usa|uk)\b/i.test(text)) {
      return true
    }
    if (words.length >= 5 && !/[A-Z]/.test(text.slice(1, 48))) return true
  }
  // Hyphenated slug fragments without verbs
  if (/^[a-z0-9]+(?:[\s-]+[a-z0-9$]+)+$/i.test(text) && !hasVerb(text) && !DUTY_HINT.test(text)) {
    return true
  }
  return false
}

export function scoreSentence(sentence: string): number {
  let score = 0
  if (isSlugLikeSentence(sentence)) return -20
  if (sentence.length >= 40) score += 2
  if (sentence.length >= 80) score += 1
  if (hasVerb(sentence)) score += 3
  else score -= 4
  if (DUTY_HINT.test(sentence)) score += 4
  if (MARKETING_HINT.test(sentence)) score -= 6
  if (CHECKMARK_LIST.test(sentence)) score -= 12
  // Company-only blurbs without role duties
  if (
    !DUTY_HINT.test(sentence) &&
    /\b(?:we are|we're|our (?:company|team|mission|studio)|founded|headquartered)\b/i.test(sentence)
  ) {
    score -= 3
  }
  score -= camelCaseRunOnScore(sentence) * 3
  if (isChromeSentence(sentence)) score -= 10
  if (AUTH_WALL_HINT.test(sentence)) score -= 8
  if (BROKEN_REDACTION.test(sentence)) score -= 10
  if (/[/[]/.test(sentence) && /images?\//i.test(sentence)) score -= 5
  return score
}

function stripPageChrome(text: string): string {
  let out = stripMarkdownMedia(text)
    .replace(/…+/g, '. ')
    .replace(LINKEDIN_CRITERIA, ' ')
    .replace(FAQ_QUESTION, ' ')
    .replace(
      /\s*[·•|]\s*[^.!?\n]*(?:Fundamentals|Frequently asked questions|Certificate|from Prosple|View or apply|Sponsor Us|Refreshed hourly)[^.!?\n]*/gi,
      '. '
    )
    // Orphaned FAQ answers left after the question label was stripped: ": This is …"
    .replace(/(?:^|[.!?]\s*):+\s+/g, '. ')
    .replace(/^\s*:+\s*/g, '')
    // Leading · / bullet crumbs: "· How long…" or "· This is…"
    .replace(/^\s*[·•]+\s*/g, '')
    .replace(/\s+[·•]+\s+/g, '. ')
    // Leading metadata runs: "–Singapore $800 - $1,000 per month Internship No experience required SG Responsibilities…"
    .replace(
      /^[\s–—\-]*[A-Za-z][\w .-]{0,40}?(?:\$|₹|£|€)\s?[\d,][^.!?]{0,120}?(?:No experience required|Internship|Full[\s-]?time|Part[\s-]?time)[^.!?]{0,60}?(?=Responsibilities|Requirements|About the role|What you.?ll|You will|Menu Design)/i,
      ''
    )
    .replace(
      /^[\s–—\-]*(?:[A-Za-z][\w .-]{1,40}\s+)?(?:\$|₹|£|€)\s?[\d,]+(?:\s*[-–]\s*(?:\$|₹|£|€)?\s?[\d,]+)?\s*(?:per\s+)?(?:month|mo|year|yr)?[^.!?]{0,80}?(?=Responsibilities|Requirements|You will|Menu Design)/i,
      ''
    )
    .replace(
      /^[\s–—\-]*[A-Za-z][\w .-]{1,40}\s+(?:\$|₹|£|€)[^.!?]{0,100}?(?:No experience required\s+)?[A-Z]{2}\s+(?=Responsibilities|Requirements|Menu)/i,
      ''
    )
  for (const pattern of PAGE_CHROME_PATTERNS) {
    out = out.replace(pattern, ' ')
  }
  return out
}

export function scoreAndKeepSentences(text: string, maxSentences = 3): string {
  const sectioned = preferRoleSections(stripMarkdownMedia(text))
  const cleaned = stripPageChrome(sectioned).replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  // Split checkmark perk lists into their own units so they can be dropped.
  const normalized = cleaned.replace(/\s*[✔✓☑✅]\s*/g, '. ')
  const parts = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized]
  const seen = new Set<string>()
  return parts
    .map((part) => part.replace(/^:+\s*/, '').trim())
    .filter((part) => part.length > 12)
    .filter((part) => !BROKEN_REDACTION.test(part))
    .filter((part) => !/^(?:seniority level|employment type)\b/i.test(part))
    .filter((part) => !isSlugLikeSentence(part))
    .filter((part) => !CHECKMARK_LIST.test(part))
    .filter((part) => {
      const key = part.toLowerCase().replace(/\s+/g, ' ')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((part) => ({ part, score: scoreSentence(part) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => normalized.indexOf(a.part) - normalized.indexOf(b.part))
    .map((row) => row.part)
    .join(' ')
    .trim()
}

/** Prefer Responsibilities / Requirements sections when present. */
export function preferRoleSections(text: string): string {
  if (!text) return ''
  const section = text.match(
    /(?:^|\n)\s*(?:Responsibilities|Requirements|What you(?:'|’)ll do|About the role|Role overview|Key responsibilities)\b[:\s]*([\s\S]{40,1200}?)(?=\n\s*(?:Benefits|Perks|About (?:us|the company)|How to apply|Equal opportunity|$))/i
  )
  if (section?.[1]) return section[1].trim()
  const inline = text.match(
    /\b(?:Responsibilities|Requirements)\b[:\s]+([\s\S]{40,800}?)(?=\b(?:Benefits|Perks|About us|How to apply)\b|$)/i
  )
  return inline?.[1]?.trim() || text
}

/** Lightweight readability: drop chrome, keep scored prose. */
export function extractMainListingText(raw: string, maxSentences = 3): string {
  if (!raw) return ''
  let html = raw
  const mainMatch = html.match(/<(?:article|main)[^>]*>([\s\S]*?)<\/(?:article|main)>/i)
  if (mainMatch) html = mainMatch[1]
  html = html
    .replace(/<(?:nav|header|footer|aside|form)[^>]*>[\s\S]*?<\/(?:nav|header|footer|aside|form)>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')

  let text = stripHtml(html, { preserveBreaks: true })
  text = preferRoleSections(text)
  text = stripPageChrome(text)
  text = cleanListingText(text)
  return scoreAndKeepSentences(text, maxSentences)
}

export function takeFirstSentences(text: string, max = 3): string {
  return scoreAndKeepSentences(text, max)
}

export function looksRemote(text: string): boolean {
  return REMOTE_HINT.test(text)
}

/**
 * Verified remote only when:
 * - schema.org jobLocationType is TELECOMMUTE, or
 * - the body says remote / WFH without a hybrid or on-site qualifier.
 * A title that merely starts with "Remote" is not enough.
 */
export function isVerifiedRemoteListing(input: {
  description?: string
  title?: string
  location?: string
  jsonLdRemote?: boolean
}): boolean {
  if (input.jsonLdRemote === true) return true
  const body = `${input.description || ''}`.trim()
  if (!body) return false
  if (HYBRID_ONSITE_HINT.test(body) || HYBRID_ONSITE_HINT.test(input.location || '')) return false
  if (HYBRID_ONSITE_HINT.test(input.title || '')) return false
  // Body must itself claim remote/WFH (not only the title).
  return REMOTE_HINT.test(body)
}

/** Parse "1 year ago" / "8 months ago" / "3w ago" into age in ms, or null. */
export function parseRelativeAgeMs(text: string): number | null {
  if (!text) return null
  const long = text.match(/\b(\d+)\s*(year|yr|month|mo|week|wk|day)s?\s+ago\b/i)
  if (long) {
    const n = Number(long[1])
    const unit = long[2].toLowerCase()
    if (unit.startsWith('year') || unit === 'yr') return n * 365.25 * 24 * 60 * 60 * 1000
    if (unit.startsWith('month') || unit === 'mo') return n * 30.5 * 24 * 60 * 60 * 1000
    if (unit.startsWith('week') || unit === 'wk') return n * 7 * 24 * 60 * 60 * 1000
    return n * 24 * 60 * 60 * 1000
  }
  const short = text.match(/\b(\d+)\s*([dhwmy])\s+ago\b/i)
  if (!short) return null
  const n = Number(short[1])
  const unit = short[2].toLowerCase()
  if (unit === 'y') return n * 365.25 * 24 * 60 * 60 * 1000
  if (unit === 'm') return n * 30.5 * 24 * 60 * 60 * 1000
  if (unit === 'w') return n * 7 * 24 * 60 * 60 * 1000
  if (unit === 'h') return n * 60 * 60 * 1000
  return n * 24 * 60 * 60 * 1000
}

/** Absolute posted dates from InternSG / board copy, e.g. "Posted: 10 June 2025". */
export function extractPostedMs(text: string): number | null {
  if (!text) return null
  // Require an explicit posted/listed cue — bare "updated resume" / "listed requirements" do not count.
  const patterns = [
    /\b(?:posted|published|date posted|listing date|listed on|listed date)\s*(?:on|:)?\s*([^.!\n|]{4,40})/i,
    /\b(?:last\s+updated|updated on|date updated)\s*:?\s*([^.!\n|]{4,40})/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (!match?.[1]) continue
    const parsed = parseFlexibleDate(match[1].trim())
    if (parsed != null) return parsed
  }
  // InternSG / board meta: "June 2025 · Company · Singapore" at the start of a line.
  // Do not match bare cohort dates mid-sentence ("from May 2024 cohort").
  const metaMonthYear = text.match(
    /(?:^|\n)\s*(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(\d{4})\s*[·|]/i
  )
  if (metaMonthYear) {
    const month = MONTH_INDEX[metaMonthYear[1].toLowerCase()]
    if (month != null) {
      return Date.UTC(Number(metaMonthYear[2]), month + 1, 0, 23, 59, 59)
    }
  }
  return null
}

/** ISO posted timestamp when a real posted age/date is known. */
export function extractPostedDateIso(
  input: { description?: string; title?: string; datePosted?: string; html?: string; now?: number }
): string | undefined {
  if (input.datePosted) {
    const parsed = parseFlexibleDate(input.datePosted) ?? Date.parse(input.datePosted)
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  }
  if (input.html) {
    const fromHtml = extractPostedDateFromHtml(input.html)
    if (fromHtml) return fromHtml
  }
  const now = input.now ?? Date.now()
  const age = listingAgeMs({
    description: input.description,
    title: input.title,
    datePosted: input.datePosted,
    now,
  })
  if (age == null) return undefined
  return new Date(now - age).toISOString()
}

/** Greenhouse `updated_at`, Lever `createdAt`, LinkedIn listedAt, and meta datePublished. */
export function extractPostedDateFromHtml(html: string): string | undefined {
  if (!html) return undefined
  const patterns = [
    /"datePosted"\s*:\s*"([^"]+)"/i,
    /"updated_at"\s*:\s*"([^"]+)"/i,
    /"updatedAt"\s*:\s*"([^"]+)"/i,
    /"createdAt"\s*:\s*(\d{10,13})/i,
    /"createdAt"\s*:\s*"([^"]+)"/i,
    /"created_at"\s*:\s*"([^"]+)"/i,
    /"listedAt"\s*:\s*(\d{10,13})/i,
    /"listedAt"\s*:\s*"([^"]+)"/i,
    /"datePublished"\s*:\s*"([^"]+)"/i,
    /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']article:published_time["']/i,
  ]
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (!match?.[1]) continue
    const raw = match[1].trim()
    if (/^\d{10,13}$/.test(raw)) {
      const ms = raw.length >= 13 ? Number(raw) : Number(raw) * 1000
      if (!Number.isNaN(ms)) return new Date(ms).toISOString()
      continue
    }
    const parsed = parseFlexibleDate(raw) ?? Date.parse(raw)
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  }
  // LinkedIn often only exposes relative age in the visible chrome.
  const relative = parseRelativeAgeMs(stripHtmlLite(html.slice(0, 40_000)))
  if (relative != null) return new Date(Date.now() - relative).toISOString()
  return undefined
}

function stripHtmlLite(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

export function listingAgeMs(input: {
  description?: string
  title?: string
  datePosted?: string
  now?: number
}): number | null {
  const now = input.now ?? Date.now()
  if (input.datePosted) {
    const parsed = parseFlexibleDate(input.datePosted) ?? Date.parse(input.datePosted)
    if (!Number.isNaN(parsed)) return Math.max(0, now - parsed)
  }
  // Prefer description alone so InternSG "June 2025 · …" meta still matches at ^
  // when a title is prepended for other posted/relative patterns.
  const absolute =
    extractPostedMs(input.description || '') ??
    extractPostedMs(input.title || '') ??
    extractPostedMs(`${input.title || ''} ${input.description || ''}`)
  if (absolute != null) return Math.max(0, now - absolute)
  const hay = `${input.title || ''} ${input.description || ''}`
  return parseRelativeAgeMs(hay)
}

/** True when listing is older than ~6 months (for dropping / down-ranking). */
export function isOlderThanSixMonths(input: {
  description?: string
  title?: string
  datePosted?: string
  now?: number
}): boolean {
  const age = listingAgeMs(input)
  return age != null && age > STALE_MS
}

/** Hide Posted labels older than ~12 months (evergreen ATS createdAt noise). */
export const POSTED_AGO_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000

/** Human "Posted X ago" label when a real posted date/age is known and recent. */
export function formatPostedAgo(input: {
  description?: string
  title?: string
  datePosted?: string
  now?: number
}): string | null {
  const age = listingAgeMs(input)
  if (age == null) return null
  // Evergreen Lever/Greenhouse createdAt (years old) should not render as Posted.
  if (age > POSTED_AGO_MAX_AGE_MS) return null
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  const week = 7 * day
  const month = 30.5 * day
  let label: string
  if (age < hour) {
    const n = Math.max(1, Math.round(age / minute))
    label = n === 1 ? '1 minute' : `${n} minutes`
  } else if (age < day) {
    const n = Math.max(1, Math.round(age / hour))
    label = n === 1 ? '1 hour' : `${n} hours`
  } else if (age < week) {
    const n = Math.max(1, Math.round(age / day))
    label = n === 1 ? '1 day' : `${n} days`
  } else if (age < month) {
    const n = Math.max(1, Math.round(age / week))
    label = n === 1 ? '1 week' : `${n} weeks`
  } else {
    const n = Math.max(1, Math.round(age / month))
    label = n === 1 ? '1 month' : `${n} months`
  }
  return `Posted ${label} ago`
}

/** Parse dates like "10th September 2025", "2025-09-10", or "Sep 10, 2025". */
export function parseFlexibleDate(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  const iso = Date.parse(text)
  if (!Number.isNaN(iso)) return iso

  const dayMonthYear = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\s+(\d{4})\b/
  )
  if (dayMonthYear) {
    const month = MONTH_INDEX[dayMonthYear[2].toLowerCase()]
    if (month != null) {
      const stamp = Date.UTC(Number(dayMonthYear[3]), month, Number(dayMonthYear[1]), 23, 59, 59)
      if (!Number.isNaN(stamp)) return stamp
    }
  }

  const monthDayYear = text.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/)
  if (monthDayYear) {
    const month = MONTH_INDEX[monthDayYear[1].toLowerCase()]
    if (month != null) {
      const stamp = Date.UTC(Number(monthDayYear[3]), month, Number(monthDayYear[2]), 23, 59, 59)
      if (!Number.isNaN(stamp)) return stamp
    }
  }

  const monthYear = text.match(/^\s*([A-Za-z]{3,9})\.?\s+(\d{4})\s*$/)
  if (monthYear) {
    const month = MONTH_INDEX[monthYear[1].toLowerCase()]
    if (month != null) {
      return Date.UTC(Number(monthYear[2]), month + 1, 0, 23, 59, 59)
    }
  }
  return null
}

/** Pull application deadline / validThrough from JSON-LD or body copy. */
export function extractDeadlineMs(text: string): number | null {
  if (!text) return null
  const patterns = [
    /(?:application\s+)?deadline\s*:?\s*([^.!\n]+)/i,
    /apply\s+by\s*:?\s*([^.!\n]+)/i,
    /last\s+date(?:\s+(?:to\s+apply|for\s+application))?s?\s*:?\s*([^.!\n]+)/i,
    /valid(?:\s*through|_through)\s*:?\s*([^\s,;.]+)/i,
    /applications?\s+close(?:s|d)?\s*(?:on)?\s*:?\s*([^.!\n]+)/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (!match?.[1]) continue
    const parsed = parseFlexibleDate(match[1])
    if (parsed != null) return parsed
  }
  return null
}

export function isClosedOrStaleListing(input: {
  description?: string
  title?: string
  datePosted?: string
  validThrough?: string
  now?: number
}): boolean {
  const haystack = `${input.title || ''} ${input.description || ''}`
  if (CLOSED_HINT.test(haystack)) return true
  const now = input.now ?? Date.now()

  const deadline = extractDeadlineMs(haystack)
  if (deadline != null && deadline < now) return true

  // Do not treat internship start dates in undated ATS copy as "posted" age.
  // Only real posted dates / relative "X ago" / validThrough close a listing.

  for (const raw of [input.validThrough, input.datePosted]) {
    if (!raw) continue
    const parsed = parseFlexibleDate(raw) ?? Date.parse(raw)
    if (Number.isNaN(parsed)) continue
    if (input.validThrough && raw === input.validThrough && parsed < now) return true
    if (input.datePosted && raw === input.datePosted && now - parsed > STALE_MS) return true
  }

  const age = listingAgeMs({
    title: input.title,
    description: input.description,
    datePosted: input.datePosted,
    now,
  })
  if (age != null && age > STALE_MS) return true
  return false
}

/** Require poll role keywords in the listing title (or JobPosting title). */
export function titleMatchesPollField(title: string, field: string): boolean {
  const role = field.trim().toLowerCase()
  if (!role) return true
  const words = role
    .split(/[^a-z0-9+]+/i)
    .map((word) => word.trim())
    .filter((word) => word.length >= 3 && !ROLE_STOPWORDS.has(word))
  if (words.length === 0) return true
  const hay = title.toLowerCase()
  const stem = (word: string) => word.replace(/ing$/i, '').replace(/ers?$/i, 'er')
  const hits = words.filter((word) => {
    if (hay.includes(word)) return true
    const stemmed = stem(word)
    return Boolean(stemmed) && (hay.includes(stemmed) || stem(hay).includes(stemmed))
  })
  if (
    /\bmarketing\b/.test(role) &&
    /\b(?:marketing|brand|seo|sem|content|social media|growth marketing|communications?)\b/i.test(hay)
  ) {
    return true
  }
  if (words.length === 1) return hits.length === 1
  if (hits.length >= Math.ceil(words.length * 0.5)) return true

  // Common SWE / CS title variants that boards use instead of the poll phrasing.
  if (/software/.test(role) && /engineer/.test(role)) {
    const sweRole =
      /\b(?:software|swe|developer|programmer|fullstack|full[\s-]?stack|backend|front[\s-]?end|platform|devops|sre)\b/i.test(
        hay
      )
    const sweVerb =
      /\b(?:engineer|engineering|developer|programmer|swe|devops|sre|intern(?:ship)?)\b/i.test(hay)
    if (sweRole && sweVerb) return true
  }
  // Data science boards often say scientist / analyst / ML instead of "data science".
  if (/data/.test(role) && /scien/.test(role)) {
    if (
      /\b(?:data\s+scientists?|data\s+science|data\s+analysts?|machine\s+learning|ml\s+engineer|mlops|applied\s+scientists?|analytics)\b/i.test(
        hay
      )
    ) {
      return true
    }
  }
  return false
}

/** Accept only short geocodable / known places — never description prose. */
export function isPlausibleLocation(value: string, options: { fromJsonLd?: boolean } = {}): boolean {
  const raw = value.replace(/\s+/g, ' ').trim()
  if (!raw) return false
  if (/^remote$/i.test(raw) || /\b(?:worldwide|global|anywhere)\b/i.test(raw)) return true
  if (LOCATION_CATEGORY.test(raw)) return false
  // Description blobs: sentences, office marketing, truncated crumbs.
  if (raw.length > 56) return false
  if (/[.!?]/.test(raw) && !/\b(?:st|mt|ft)\./i.test(raw)) return false
  if (/\b(?:office|campus|hq|headquarters|the crit|criteria|responsib|requirement|you will)\b/i.test(raw)) {
    return false
  }
  const words = raw.split(/\s+/).filter(Boolean)
  if (words.length > 6) return false
  if (KNOWN_PLACE.test(raw)) return true
  // City, ST / City, Country
  if (/^[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,3},\s*[A-Z]{2,}(?:\s+[A-Za-z]+)?$/.test(raw)) {
    return true
  }
  // Short structured addresses from JSON-LD (e.g. "One-North, Singapore").
  if (options.fromJsonLd && words.length <= 5 && /^[\w .,'()-]+$/u.test(raw)) {
    return true
  }
  return false
}

/** Prefer a known city/country token when a longer string leaked in. */
export function extractKnownPlace(value: string): string {
  const raw = value.replace(/\s+/g, ' ').trim()
  if (!raw) return ''
  if (isPlausibleLocation(raw)) return raw
  const city = raw.match(
    /\b(Taguig|Manila|Singapore|Jakarta|Kuala Lumpur|Bangkok|Mumbai|Bengaluru|Bangalore|Delhi|Hyderabad|Chennai|Pune|Hong Kong|London|Remote)\b/i
  )
  return city?.[1] ? sanitizeLocationValue(city[1]) : ''
}

export function sanitizeLocationValue(
  value: string,
  options: { fromJsonLd?: boolean } = {}
): string {
  const raw = value.replace(/\s+/g, ' ').trim()
  if (!raw) return ''
  if (/^not remote:/i.test(raw)) {
    const inner = raw.replace(/^not remote:\s*/i, '').trim()
    const cleaned = isPlausibleLocation(inner, options) ? inner : extractKnownPlace(inner)
    if (!cleaned) return ''
    return formatNotRemoteLabel(cleaned)
  }
  if (isPlausibleLocation(raw, options)) return raw
  return extractKnownPlace(raw)
}

function deadlineIsoFromText(...chunks: string[]): string | undefined {
  for (const chunk of chunks) {
    const ms = extractDeadlineMs(chunk)
    if (ms != null) return new Date(ms).toISOString()
  }
  return undefined
}

function fromPlainDescription(
  description: string,
  source: ExtractSource,
  extras: Partial<ExtractedListing> = {}
): ExtractedListing {
  // Capture posted age from the raw snippet before chrome strips "3d ago" / "Posted …".
  const datePosted =
    extras.datePosted ||
    extractPostedDateIso({ description, title: extras.title }) ||
    undefined
  const text =
    scoreAndKeepSentences(cleanListingText(description), 3) || cleanListingText(extras.title || '')
  const validThrough =
    extras.validThrough || deadlineIsoFromText(description, text, extras.title || '')
  return {
    ...extras,
    description: text,
    datePosted,
    validThrough,
    remote:
      extras.remote ??
      (isVerifiedRemoteListing({
        description: text,
        title: extras.title,
        location: extras.location,
      })
        ? true
        : null),
    source,
    closed:
      extras.closed ??
      isClosedOrStaleListing({
        description: `${description} ${text}`,
        title: extras.title,
        datePosted,
        validThrough,
      }),
  }
}

function withHtmlPostedDate(listing: ExtractedListing, html: string): ExtractedListing {
  if (listing.datePosted || !html) return listing
  const fromHtml = extractPostedDateFromHtml(html)
  return fromHtml ? { ...listing, datePosted: fromHtml } : listing
}

/**
 * Structural listing extract priority:
 * JSON-LD JobPosting → og/meta description → provider snippet → readability → title.
 * Never returns auth-wall chrome as the description.
 */
export function extractListingContent(raw: string, options: ExtractListingOptions = {}): ExtractedListing {
  const snippet = options.snippet || ''
  const title = options.title || ''
  const page = raw || ''

  const pageIsWall = page ? looksLikeAuthWall(page) : false
  const usablePage = page && !pageIsWall ? page : ''

  // Prefer JobPosting JSON-LD / og:description even when the HTML shell is an auth wall
  // (e.g. "Welcome back" chrome around a real schema.org description).
  const structuredPage = page || usablePage
  if (structuredPage) {
    const fromJson = parseJobPostingJsonLd(structuredPage)
    if (fromJson?.description && !looksLikeAuthWall(fromJson.description)) {
      return withHtmlPostedDate(fromJson, structuredPage)
    }
    const og = parseOpenGraphDescription(structuredPage)
    if (og && !looksLikeAuthWall(og) && og.replace(/\s+/g, ' ').trim().length >= 40) {
      return withHtmlPostedDate(
        fromPlainDescription(og, 'og', {
          title: title || undefined,
          datePosted: fromJson?.datePosted,
          validThrough: fromJson?.validThrough,
          company: fromJson?.company,
          location: fromJson?.location,
          remote: fromJson?.remote ?? null,
        }),
        structuredPage
      )
    }
  }

  // JSON-LD sometimes appears inside the provider snippet itself
  const snippetJson = snippet ? parseJobPostingJsonLd(snippet) : null
  if (snippetJson?.description && !looksLikeAuthWall(snippetJson.description)) {
    return withHtmlPostedDate(snippetJson, usablePage || snippet)
  }

  if (snippet && !looksLikeAuthWall(snippet)) {
    return withHtmlPostedDate(
      fromPlainDescription(snippet, 'snippet', { title: title || undefined }),
      usablePage
    )
  }

  if (usablePage) {
    const readability = extractMainListingText(usablePage, 3)
    if (readability && !looksLikeAuthWall(readability)) {
      return withHtmlPostedDate(
        fromPlainDescription(readability, 'readability', { title: title || undefined }),
        usablePage
      )
    }
  }

  // Last resort: title only (never wall text)
  return withHtmlPostedDate(
    {
      description: cleanListingText(title),
      remote: null,
      source: 'title',
      title: title || undefined,
    },
    usablePage
  )
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return ''
  }
}

export function isPreferredAtsHost(url: string): boolean {
  return ATS_HOST.test(hostOf(url)) || ATS_HOST.test(url)
}

/** Employer crumbs scraped from JobStreet search titles like "… - Dec 2026". */
export function looksLikeDateEmployer(value: string | null | undefined): boolean {
  const trimmed = (value || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return false
  if (/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}$/i.test(trimmed)) {
    return true
  }
  if (/^\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}$/i.test(trimmed)) {
    return true
  }
  if (/^20\d{2}$/.test(trimmed)) return true
  return false
}

/** Plural "Jobs" / "Internships" boards that list many postings. */
export function isAggregatorListingTitle(title: string): boolean {
  const t = title.trim()
  if (!t) return false
  // "Remote Data Analyst Jobs — Work From Home (2026) | Jobfound"
  if (AGGREGATOR_TITLE.test(t)) return true
  // MyCareersFuture / board chrome: "… Engineering Jobs Singapore | My Careers Future Singapore"
  // Normalise spaces so "MyCareersFuture" / "My Careers Future" both match.
  const compactTitle = t.toLowerCase().replace(/\s+/g, '')
  if (
    /\|\s*(?:my\s*careers?\s*future|jobstreet|linked\s*in|indeed|internsg|glassdoor|nodesk|jobfound)(?:\s+singapore)?\s*$/i.test(
      t
    ) ||
    /\|(?:mycareersfuture|jobstreet|linkedin|indeed|internsg|glassdoor)(?:singapore)?$/i.test(compactTitle)
  ) {
    return true
  }
  if (/\b(?:engineering\s+)?jobs\s+singapore\b/i.test(t) || /(?:engineering)?jobssingapore/.test(compactTitle)) {
    return true
  }
  // JobStreet SERP: "Software Engineer Internship Full Time Jobs in Singapore - Dec 2026"
  // Require plural "jobs in" plus a place or month-year tail so real postings survive.
  if (
    /\bjobs in\b/i.test(t) &&
    (/\b(?:singapore|india|remote)\b/i.test(t) ||
      /\s[-–—]\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}\s*$/i.test(
        t
      ) ||
      /\b(?:full[\s-]?time|part[\s-]?time|internship)\b.+\bjobs in\b/i.test(t))
  ) {
    return true
  }
  if (
    /\b(?:jobs|vacancies|openings)\b/i.test(t) &&
    /\s[-–—]\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}\s*$/i.test(t)
  ) {
    return true
  }
  // "Remote Data Analyst Jobs - NoDesk"
  if (/\bjobs\b\s*[-—|:]\s*[A-Za-z]/i.test(t)) return true
  // "Remote IT & Software Internships" style boards (plural + category, no employer)
  if (
    /\binternships\b/i.test(t) &&
    /\b(?:remote|it\s*&\s*software|software|data|design|marketing)\b/i.test(t) &&
    !/\bat\b|\b[—|]\s*[A-Z]/.test(t)
  ) {
    return true
  }
  if (/\b(?:jobfound|nodesk|internearn|we work remotely|nodesk)\b/i.test(t)) return true
  // Several postings implied: "Jobs" plural without a single role employer
  if (/\bjobs\b/i.test(t) && /\b(?:remote|work from home|wfh)\b/i.test(t) && !/\bintern\b/i.test(t)) {
    return true
  }
  // "X Jobs | SiteName" or "X Internships | SiteName"
  if (/\b(?:jobs|internships)\b.+\|\s*[A-Za-z]/i.test(t)) return true
  return false
}

/** Body that lists several openings rather than one role. */
export function looksLikeMultiPostingPage(text: string): boolean {
  if (!text) return false
  const jobMarkers = text.match(
    /\b(?:apply now|view job|see (?:job|listing)|open positions?|current openings?|featured jobs?)\b/gi
  )
  if (jobMarkers && jobMarkers.length >= 3) return true
  const roleLines = text.match(
    /(?:^|\n)\s*(?:[-•*]|\d+[.)])\s*[A-Z][^\n]{8,60}\b(?:intern|analyst|engineer|designer|developer|manager)\b/gi
  )
  return Boolean(roleLines && roleLines.length >= 3)
}

export function isAggregatorLanding(
  url: string,
  title = '',
  description = '',
  company = ''
): boolean {
  const employer = (company || '').replace(/\s+/g, ' ').trim()
  // Dedicated postings (LinkedIn /jobs/view/, Lever, Greenhouse, MCF /job/) are never SERPs.
  // Scraped titles such as "Data Scientist Jobs in Singapore" still point at one job page.
  // Still reject when the employer itself is the job board (home / SERP scrape).
  if (isDedicatedJobPostingUrl(url)) {
    if (isJobBoardName(employer) || looksLikeDateEmployer(employer)) return true
    return false
  }
  if (isBoardHomepageUrl(url) || isSearchIndexUrl(url)) return true
  if (isAggregatorListingTitle(title)) return true
  // Empty employer on a board-style title is almost always a SERP / home card.
  if (!employer && isAggregatorListingTitle(title)) return true
  if (isJobBoardName(employer) || looksLikeDateEmployer(employer)) return true
  if (looksLikeMultiPostingPage(description)) return true
  const host = hostOf(url)
  if (AGGREGATOR_HOST_EXTRA.test(host)) return true
  if (/jobnewspost\.com/i.test(host) || /apply\.jobnewspost\.com/i.test(url)) return true
  if (/jobstreet\./i.test(host) && (/-jobs(?:\/|$)/i.test(url) || /\/jobs-in-/i.test(url) || /job-search/i.test(url))) {
    return true
  }
  if (/mycareersfuture\.gov\.sg/i.test(host) && !/\/job\//i.test(url)) return true
  if (AGGREGATOR_HOST.test(host) && /\/(?:job|jobs|view|apply)\b/i.test(url) === false) {
    return true
  }
  // Indeed / Glassdoor search index paths even when they look job-ish
  if (/indeed\./i.test(host) && /\/q-[^/]+jobs\.html/i.test(url)) return true
  if (/glassdoor\./i.test(host) && /SRCH_/i.test(url)) return true
  if (/linkedin\.com/i.test(host) && /\/jobs\/search/i.test(url)) return true
  if (/\bhiring\s+alert\b/i.test(title)) return true
  if (/[»>]\s*apply\s+today\b/i.test(title) || /\bapply\s+now!\s*$/i.test(title)) return true
  if (/\blaunched\s+free\b/i.test(title) && /\bcourse\b/i.test(title)) return true
  if (/jobnewspost/i.test(url)) return true
  return false
}

/** Higher is better. Prefer employer/ATS pages over aggregator spam. */
export function listingSourceScore(input: {
  url: string
  title: string
  source?: string
  description?: string
  datePosted?: string
  now?: number
}): number {
  let score = 0
  if (isPreferredAtsHost(input.url)) score += 40
  if (
    input.source === 'adzuna' ||
    input.source === 'jobicy' ||
    input.source === 'jooble' ||
    input.source === 'reed' ||
    input.source === 'usajobs' ||
    input.source === 'mycareersfuture' ||
    input.source === 'devitjobs' ||
    input.source === 'findwork' ||
    input.source === 'careerjet'
  ) {
    score += 15
  }
  if (
    input.source === 'remotive' ||
    input.source === 'himalayas' ||
    input.source === 'arbeitnow' ||
    input.source === 'remoteok' ||
    input.source === 'aijobs' ||
    input.source === 'aidevjobs'
  ) {
    score += 10
  }
  if (isAggregatorLanding(input.url, input.title, input.description)) score -= 50
  if (/hiring\s+alert/i.test(input.title)) score -= 30
  if (/apply\s+(today|now)/i.test(input.title)) score -= 20
  if (/iagora|jora\.|prosple|jobnewspost/i.test(input.url)) score -= 25
  if (/glassdoor\./i.test(input.url)) score -= 40
  // Down-rank listings older than ~6 months (e.g. LinkedIn "1 year ago")
  if (
    isOlderThanSixMonths({
      title: input.title,
      description: input.description,
      datePosted: input.datePosted,
      now: input.now,
    })
  ) {
    score -= 35
  }
  return score
}

export function formatNotRemoteLabel(location: string): string {
  const place = location.trim() || 'unknown location'
  return `Not remote: ${place}`
}

export function wantsRemoteSearch(poll: { location?: string; workplace?: string }): boolean {
  const location = (poll.location || '').trim()
  const workplace = (poll.workplace || '').trim()
  return workplace === 'remote' || /\bremote\b/i.test(location)
}

/** Pull a place name from prose when structured location is missing. */
export function inferLocationFromText(text: string): string {
  if (!text) return ''
  if (
    isVerifiedRemoteListing({ description: text }) &&
    !/\bin\s+[A-Z][a-z]+/.test(text) &&
    !HYBRID_ONSITE_HINT.test(text)
  ) {
    return 'Remote'
  }
  const match = text.match(
    /\bin\s+([A-Z][A-Za-z.]+(?:\s+[A-Z][A-Za-z.]+){0,2}(?:,\s*[A-Z]{2})?)\b/
  )
  const fromIn = match?.[1]?.trim() || ''
  if (fromIn) return sanitizeLocationValue(fromIn)
  const city = text.match(
    /\b(Taguig|Manila|Singapore|Jakarta|Kuala Lumpur|Bangkok|Mumbai|Bengaluru|Bangalore|Delhi|Hyderabad|Chennai|Pune)(?:,\s*(Philippines|Indonesia|Malaysia|Thailand|India))?\b/i
  )
  if (!city) return ''
  const place = city[2] ? `${city[1]}, ${city[2]}` : city[1]
  return sanitizeLocationValue(place)
}

export function resolveCandidateLocation(input: {
  location: string
  description?: string
  title?: string
  /** True when schema.org jobLocationType is TELECOMMUTE. */
  jsonLdRemote?: boolean
  /** True when location came from JSON-LD jobLocation. */
  locationFromJsonLd?: boolean
  pollWantsRemote: boolean
}): { location: string; isRemote: boolean; verifiedRemote: boolean } {
  const structured = sanitizeLocationValue(input.location.trim(), {
    fromJsonLd: input.locationFromJsonLd,
  })
  // Don't treat a bare "Remote" location label as a place when body is hybrid/onsite.
  const structuredSafe =
    /^remote$/i.test(structured) &&
    !isVerifiedRemoteListing({
      description: input.description,
      title: input.title,
      location: structured,
      jsonLdRemote: input.jsonLdRemote,
    })
      ? ''
      : structured
  const inferred = !structuredSafe
    ? inferLocationFromText(`${input.title || ''} ${input.description || ''}`)
    : ''
  const raw = (structuredSafe || inferred).trim()
  const verifiedRemote = isVerifiedRemoteListing({
    description: input.description,
    title: input.title,
    location: raw,
    jsonLdRemote: input.jsonLdRemote,
  })
  if (input.pollWantsRemote) {
    if (verifiedRemote) {
      const place =
        raw && !/^remote$/i.test(raw) && isPlausibleLocation(raw, { fromJsonLd: input.locationFromJsonLd })
          ? raw
          : 'Remote'
      return { location: place, isRemote: true, verifiedRemote: true }
    }
    if (raw && !/^see listing$/i.test(raw) && !/^remote$/i.test(raw)) {
      return { location: formatNotRemoteLabel(raw), isRemote: false, verifiedRemote: false }
    }
    return { location: formatNotRemoteLabel('location not stated'), isRemote: false, verifiedRemote: false }
  }
  // Non-remote searches: never stamp location as "Remote".
  const place =
    raw && !/^see listing$/i.test(raw) && !/^remote$/i.test(raw)
      ? raw
      : ''
  return {
    location: place,
    isRemote: verifiedRemote,
    verifiedRemote,
  }
}
