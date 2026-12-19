import { cleanListingText, stripHtml } from './listing-text'

export type ExtractSource = 'jsonld' | 'og' | 'snippet' | 'readability' | 'title'

export interface ExtractedListing {
  title?: string
  company?: string
  location?: string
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

const CLOSED_HINT =
  /\b(?:no longer accepting applications|this position is already closed|position has been filled|job has been closed|no longer available|applications? (?:are|have been) closed)\b/i

const AUTH_WALL_HINT =
  /\b(?:sign in|log in|login|join now|register|create (?:an )?account|are you a jobseeker or an employer|get jora app|be among the first \d+ applicants|sign in to access|user agreement|privacy policy)\b/i

/** Page chrome phrases — match the phrase only (do not eat the next sentence). */
const PAGE_CHROME_PATTERNS: RegExp[] = [
  /\bSign in to tailor your resume\b/gi,
  /\b\d+\s+Visits\s*\|\s*\d+\s+Applicants\b/gi,
  /\bRegister or Login to apply\b/gi,
  /\b\d+[dhwm]\s+ago(?:,?\s*from\s+[A-Za-z0-9]+)?/gi,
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
  /(?:^|\.)(?:boards\.greenhouse\.io|jobs\.lever\.co|.*\.myworkdayjobs\.com|wd\d*\.myworkdayjobs\.com|mycareersfuture\.gov\.sg|jobs\.ashbyhq\.com|apply\.workable\.com|jobs\.jobvite\.com|.*\.greenhouse\.io)\b/i

const AGGREGATOR_HOST =
  /(?:^|\.)(?:jobnewspost|jobs2careers|jobisjob|careerjet|jooble|neuvoo|adzuna|indeed|glassdoor|ziprecruiter|jora|iagora|prosple|talent\.com|simplyhired)\.(?:com|com\.au|sg|in)\b/i

const STALE_MS = 1000 * 60 * 60 * 24 * 183 // ~6 months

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
      const validThrough = textField(posting.validThrough) || undefined
      return {
        title: textField(posting.title) || undefined,
        company: textField(asRecord(posting.hiringOrganization)?.name) || undefined,
        location: location || undefined,
        description,
        remote: remote ?? (REMOTE_HINT.test(`${location} ${description}`) ? true : null),
        datePosted,
        validThrough,
        salary: salaryFromJsonLd(posting),
        source: 'jsonld',
        closed: isClosedOrStaleListing({ description, datePosted, validThrough }),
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
    /\b\d+[dhwm]\s+ago\b/i.test(sentence) ||
    /\bfrom prosple\b/i.test(sentence) ||
    /\bview or apply(?: for(?: this)? job)?\b/i.test(sentence) ||
    /\bindependent directory\b/i.test(sentence) ||
    /\brefreshed hourly\b/i.test(sentence) ||
    /\bsponsor us\b/i.test(sentence) ||
    /\bdashboard\s*practice/i.test(sentence) ||
    /\blog\s*in\s*sign\s*up\b/i.test(sentence) ||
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

export function scoreSentence(sentence: string): number {
  let score = 0
  if (sentence.length >= 40) score += 2
  if (sentence.length >= 80) score += 1
  if (hasVerb(sentence)) score += 3
  else score -= 4
  score -= camelCaseRunOnScore(sentence) * 3
  if (isChromeSentence(sentence)) score -= 10
  if (AUTH_WALL_HINT.test(sentence)) score -= 8
  if (/[/[]/.test(sentence) && /images?\//i.test(sentence)) score -= 5
  return score
}

function stripPageChrome(text: string): string {
  let out = stripMarkdownMedia(text)
    .replace(/…+/g, '. ')
    .replace(
      /\s*[·•|]\s*[^.!?\n]*(?:Fundamentals|Frequently asked questions|Certificate|from Prosple|View or apply|Sponsor Us|Refreshed hourly)[^.!?\n]*/gi,
      '. '
    )
  for (const pattern of PAGE_CHROME_PATTERNS) {
    out = out.replace(pattern, ' ')
  }
  return out
}

export function scoreAndKeepSentences(text: string, maxSentences = 3): string {
  const cleaned = stripPageChrome(stripMarkdownMedia(text)).replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  const parts = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned]
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 12)
    .map((part) => ({ part, score: scoreSentence(part) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => cleaned.indexOf(a.part) - cleaned.indexOf(b.part))
    .map((row) => row.part)
    .join(' ')
    .trim()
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
  for (const raw of [input.validThrough, input.datePosted]) {
    if (!raw) continue
    const parsed = Date.parse(raw)
    if (Number.isNaN(parsed)) continue
    if (input.validThrough && raw === input.validThrough && parsed < now) return true
    if (input.datePosted && raw === input.datePosted && now - parsed > STALE_MS) return true
  }
  return false
}

function fromPlainDescription(
  description: string,
  source: ExtractSource,
  extras: Partial<ExtractedListing> = {}
): ExtractedListing {
  const text =
    scoreAndKeepSentences(cleanListingText(description), 3) || cleanListingText(extras.title || '')
  return {
    ...extras,
    description: text,
    remote: extras.remote ?? (looksRemote(text) ? true : null),
    source,
    closed:
      extras.closed ??
      isClosedOrStaleListing({
        description: text,
        title: extras.title,
        datePosted: extras.datePosted,
        validThrough: extras.validThrough,
      }),
  }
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

  if (usablePage) {
    const fromJson = parseJobPostingJsonLd(usablePage)
    if (fromJson?.description && !looksLikeAuthWall(fromJson.description)) {
      return fromJson
    }
    const og = parseOpenGraphDescription(usablePage)
    if (og && !looksLikeAuthWall(og)) {
      return fromPlainDescription(og, 'og', {
        title: title || undefined,
        datePosted: fromJson?.datePosted,
        validThrough: fromJson?.validThrough,
        company: fromJson?.company,
        location: fromJson?.location,
        remote: fromJson?.remote ?? null,
      })
    }
  }

  // JSON-LD sometimes appears inside the provider snippet itself
  const snippetJson = snippet ? parseJobPostingJsonLd(snippet) : null
  if (snippetJson?.description && !looksLikeAuthWall(snippetJson.description)) {
    return snippetJson
  }

  if (snippet && !looksLikeAuthWall(snippet)) {
    const text = scoreAndKeepSentences(cleanListingText(snippet), 3)
    if (text) {
      return fromPlainDescription(text, 'snippet', { title: title || undefined })
    }
  }

  if (usablePage) {
    const readability = extractMainListingText(usablePage, 3)
    if (readability && !looksLikeAuthWall(readability)) {
      return fromPlainDescription(readability, 'readability', { title: title || undefined })
    }
  }

  // Last resort: title only (never wall text)
  return {
    description: cleanListingText(title),
    remote: null,
    source: 'title',
    title: title || undefined,
  }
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

export function isAggregatorLanding(url: string, title = ''): boolean {
  const host = hostOf(url)
  if (/jobnewspost\.com/i.test(host) || /apply\.jobnewspost\.com/i.test(url)) return true
  if (AGGREGATOR_HOST.test(host) && /\/(?:job|jobs|view|apply)\b/i.test(url) === false) {
    // soft
  }
  if (/\bhiring\s+alert\b/i.test(title)) return true
  if (/[»>]\s*apply\s+today\b/i.test(title) || /\bapply\s+now!\s*$/i.test(title)) return true
  if (/jobnewspost/i.test(url)) return true
  return false
}

/** Higher is better. Prefer employer/ATS pages over aggregator spam. */
export function listingSourceScore(input: { url: string; title: string; source?: string }): number {
  let score = 0
  if (isPreferredAtsHost(input.url)) score += 40
  if (input.source === 'adzuna' || input.source === 'jobicy') score += 15
  if (isAggregatorLanding(input.url, input.title)) score -= 50
  if (/hiring\s+alert/i.test(input.title)) score -= 30
  if (/apply\s+(today|now)/i.test(input.title)) score -= 20
  if (/iagora|jora\.|prosple|jobnewspost/i.test(input.url)) score -= 25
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
  if (looksRemote(text) && !/\bin\s+[A-Z]/.test(text)) return 'Remote'
  const match = text.match(
    /\bin\s+([A-Z][A-Za-z.]+(?:\s+[A-Z][A-Za-z.]+){0,2}(?:,\s*[A-Z]{2})?)\b/
  )
  return match?.[1]?.trim() || ''
}

export function resolveCandidateLocation(input: {
  location: string
  description?: string
  pollWantsRemote: boolean
}): { location: string; isRemote: boolean; verifiedRemote: boolean } {
  const inferred = !input.location.trim() ? inferLocationFromText(input.description || '') : ''
  const raw = (input.location.trim() || inferred).trim()
  const haystack = `${raw} ${input.description || ''}`
  const isRemote = looksRemote(haystack) || /^remote$/i.test(raw)
  if (input.pollWantsRemote) {
    if (isRemote) {
      return { location: raw && !/^remote$/i.test(raw) ? raw : 'Remote', isRemote: true, verifiedRemote: true }
    }
    if (raw && !/^see listing$/i.test(raw)) {
      return { location: formatNotRemoteLabel(raw), isRemote: false, verifiedRemote: false }
    }
    return { location: formatNotRemoteLabel('location not stated'), isRemote: false, verifiedRemote: false }
  }
  return {
    location: raw && !/^see listing$/i.test(raw) ? raw : '',
    isRemote,
    verifiedRemote: isRemote,
  }
}
