import { cleanListingText, stripHtml } from './listing-text'

export interface ExtractedListing {
  title?: string
  company?: string
  location?: string
  description: string
  remote: boolean | null
  datePosted?: string
  salary?: string
  source: 'jsonld' | 'readability'
}

const REMOTE_HINT =
  /\b(remote|work[\s-]?from[\s-]?home|wfh|telecommute|anywhere|distributed|fully remote)\b/i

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
]

const ATS_HOST =
  /(?:^|\.)(?:boards\.greenhouse\.io|jobs\.lever\.co|.*\.myworkdayjobs\.com|wd\d*\.myworkdayjobs\.com|mycareersfuture\.gov\.sg|jobs\.ashbyhq\.com|apply\.workable\.com|jobs\.jobvite\.com|.*\.greenhouse\.io)\b/i

const AGGREGATOR_HOST =
  /(?:^|\.)(?:jobnewspost|jobs2careers|jobisjob|careerjet|jooble|neuvoo|adzuna|indeed|glassdoor|ziprecruiter|jora|iagora|prosple|talent\.com|simplyhired)\.(?:com|com\.au|sg|in)\b/i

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
  const type = typeOf(record)
  const found: Record<string, unknown>[] = []
  if (/\bJobPosting\b/i.test(type)) found.push(record)
  if (Array.isArray(record['@graph'])) {
    found.push(...findJobPostingNodes(record['@graph']))
  }
  return found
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
  // Bare JSON-LD objects sometimes appear in search snippets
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
      const description = cleanListingText(String(posting.description || ''))
      if (!description && !textField(posting.title)) continue
      return {
        title: textField(posting.title) || undefined,
        company: textField(asRecord(posting.hiringOrganization)?.name) || undefined,
        location: location || undefined,
        description: takeFirstSentences(description, 3),
        remote: remote ?? (REMOTE_HINT.test(`${location} ${description}`) ? true : null),
        datePosted: textField(posting.datePosted) || undefined,
        salary: salaryFromJsonLd(posting),
        source: 'jsonld',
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
    /^(?:apply on stripe\.?)$/i.test(sentence.trim())
  )
}

function stripPageChrome(text: string): string {
  let out = text
    // Ellipsis often glues FAQ chrome onto the next real sentence
    .replace(/…+/g, '. ')
    // Mid-dot course / meta trails
    .replace(
      /\s*[·•|]\s*[^.!?\n]*(?:Fundamentals|Frequently asked questions|Certificate|from Prosple|View or apply)[^.!?\n]*/gi,
      '. '
    )
  for (const pattern of PAGE_CHROME_PATTERNS) {
    out = out.replace(pattern, ' ')
  }
  return out
}

function keepProseSentences(text: string, maxSentences: number): string {
  const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text]
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 12 && !isChromeSentence(part))
    .slice(0, maxSentences)
    .join(' ')
    .trim()
}

/** Lightweight readability: drop chrome, keep prose, cap to a few sentences. */
export function extractMainListingText(raw: string, maxSentences = 3): string {
  if (!raw) return ''
  let html = raw
  // Prefer main/article bodies when HTML is present
  const mainMatch = html.match(
    /<(?:article|main)[^>]*>([\s\S]*?)<\/(?:article|main)>/i
  )
  if (mainMatch) html = mainMatch[1]
  html = html
    .replace(/<(?:nav|header|footer|aside|form)[^>]*>[\s\S]*?<\/(?:nav|header|footer|aside|form)>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')

  let text = stripHtml(html, { preserveBreaks: true })
  text = stripPageChrome(text)
  text = cleanListingText(text)
  return keepProseSentences(text, maxSentences)
}

export function takeFirstSentences(text: string, max = 3): string {
  return keepProseSentences(text.replace(/\s+/g, ' ').trim(), max)
}

export function looksRemote(text: string): boolean {
  return REMOTE_HINT.test(text)
}

/**
 * Structural listing extract: JSON-LD JobPosting first, else readability + 2–3 sentences.
 */
export function extractListingContent(raw: string): ExtractedListing {
  const fromJson = parseJobPostingJsonLd(raw)
  if (fromJson?.description) return fromJson

  const description = extractMainListingText(raw, 3)
  return {
    description,
    remote: looksRemote(description) ? true : null,
    source: 'readability',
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
    // soft: many aggregators still host real postings; title spam decides drop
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

export function resolveCandidateLocation(input: {
  location: string
  description?: string
  pollWantsRemote: boolean
}): { location: string; isRemote: boolean; verifiedRemote: boolean } {
  const raw = input.location.trim()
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
