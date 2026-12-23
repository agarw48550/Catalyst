import { searchTavily } from '@/lib/search/tavily'
import { searchDuckDuckGo } from '@/lib/search/duckduckgo'
import { braveConfigured, searchBrave } from '@/lib/search/brave'
import { searchLiveJobs } from './search'
import {
  fetchAtsSeedCandidates,
  fetchMyCareersFutureCandidates,
  fetchRemotiveCandidates,
} from './ats-boards'
import { fetchArbeitnowCandidates, fetchHimalayasCandidates } from './remote-boards'
import {
  buildLocationWidenSteps,
  countryCodeFromText,
  distanceBetweenKm,
  geocodeLocation,
  proximityScore,
  resolveSearchLocation,
  type GeoHeaders,
  type LocationWidenScope,
  type ResolvedLocation,
} from './location-context'
import { SourceHealthLog } from './source-health'
import { pollToSearchQuery, type JobPoll } from './poll'
import { normalizeUrl } from './match-schema'
import {
  adzunaCountryFromLocation,
  cleanListingText,
  jobSearchEnvFromProcess,
  looksLikeJobListing,
  shouldDropForYouthOrInternship,
  under18ListingScore,
  type ExperienceLevel,
  type JobListing,
  type Workplace,
} from './filters'
import {
  extractKnownPlace,
  extractListingContent,
  extractPostedDateIso,
  isAggregatorLanding,
  isAggregatorListingTitle,
  isClosedOrStaleListing,
  isPlausibleLocation,
  isPreferredAtsHost,
  listingSourceScore,
  looksLikeAuthWall,
  resolveCandidateLocation,
  titleMatchesPollField,
  wantsRemoteSearch,
  type ExtractedListing,
} from './listing-extract'
import { isBoardHomepageUrl, isDedicatedJobPostingUrl } from './listing-text'
import { enrichTopListings } from './page-enrich'
import {
  isJobBoardName,
  isUnknownCompany,
  listingDisplayTitle,
  resolveCompanyName,
} from './company-from-title'
import { sameRoleKey } from './card-copy'
import { canonicalizeListingUrl, listingIdentityKey } from './listing-url'
import {
  employerFromGlassdoorUrl,
  employerFromInternSgUrl,
  employerFromLinkedInUrl,
} from './employer-extract'
import {
  cityAliasesFor,
  displayCompanyName,
  extractListingCityHint,
  listingFitsLocationTier,
  nearestPlaceNote,
  normalizeListingLocation,
} from './location-match'

function resolveCandidateCompany(input: {
  company?: string | null
  title?: string | null
  extracted?: string | null
  url?: string | null
}): string {
  const mapped = displayCompanyName(input.company || '') || displayCompanyName(input.extracted || '')
  if (mapped && !isUnknownCompany(mapped) && !isJobBoardName(mapped)) return mapped
  const resolved = resolveCompanyName(input)
  if (resolved) {
    const display = displayCompanyName(resolved) || resolved
    if (display && !DEPARTMENT_COMPANY.test(display)) return display
  }
  // URL slug guesses must pass the same employer sanitizer as structured names.
  for (const guess of [
    employerFromGlassdoorUrl(input.url || ''),
    employerFromInternSgUrl(input.url || ''),
    employerFromLinkedInUrl(input.url || ''),
  ]) {
    if (!guess) continue
    const cleaned = resolveCompanyName({ company: guess, title: input.title })
    if (cleaned) return displayCompanyName(cleaned) || cleaned
  }
  return ''
}

const DEPARTMENT_COMPANY =
  /^(?:product(?:\s+management)?|engineering|marketing|sales|finance|operations|design|human resources|hr|it)$/i

export interface JobCandidate {
  title: string
  company: string
  location: string
  description: string
  url: string
  jobType: string | null
  source: string
  /** True when listing is verified remote (JSON-LD TELECOMMUTE or remote wording). */
  verifiedRemote?: boolean
  datePosted?: string
  validThrough?: string
  /** Real employer domain from JobPosting / page — never invented from the title. */
  companyDomain?: string
  /** Structured salary from JobPosting baseSalary only. */
  salary?: string
  /** Geocoded listing coordinates (filled during gather). */
  latitude?: number
  longitude?: number
  /** Which location tier kept this listing. */
  locationTier?: LocationWidenScope
}

export interface GatherJobCandidatesOptions {
  age?: number | null
  /** Skip live page enrichment (tests). */
  skipEnrich?: boolean
  fetchImpl?: typeof fetch
  /** Vercel / CF geo headers for default location. */
  geo?: GeoHeaders
  /** Pre-resolved location (tests / route). */
  resolvedLocation?: ResolvedLocation
  /** Force-skip Tavily (tests that assert keyless volume). */
  skipTavily?: boolean
  /** Called after the keyless/keyed primary layer (before gap-filler / enrich). */
  onPrimary?: (candidates: JobCandidate[], location: ResolvedLocation) => void
}

export interface GatherJobCandidatesResult {
  candidates: JobCandidate[]
  location: ResolvedLocation
  sourceHealth: ReturnType<SourceHealthLog['summary']>
  /** Counts of final candidates by location tier. */
  tierCounts?: Partial<Record<LocationWidenScope, number>>
  /** Soft note when internship search fell back to entry-level roles. */
  kindNote?: string | null
}

/** Soft floor: widen sources when filtering leaves fewer than this. */
export const MATCH_CANDIDATE_FLOOR = 6

const LOCATION_SCOPE_WIDE_TO_NARROW: LocationWidenScope[] = [
  'remote',
  'country',
  'state',
  'district',
  'radius',
  'city',
]

function widestLocationScope(tiers: LocationWidenScope[]): LocationWidenScope {
  for (const scope of LOCATION_SCOPE_WIDE_TO_NARROW) {
    if (tiers.includes(scope)) return scope
  }
  return 'country'
}

export type FilterDropReason =
  | 'notListing'
  | 'aggregator'
  | 'titleMismatch'
  | 'authWall'
  | 'closedStale'
  | 'location'
  | 'kindMismatch'
  | 'youthSenior'
  | 'dedupeUrl'
  | 'dedupeRole'
  | 'unverifiedLink'
  | 'finalizeClosed'

export interface FilterStageStats {
  input: number
  notListing: number
  aggregator: number
  authWall: number
  closedStale: number
  youthSenior: number
  /** @deprecated prefer titleMismatch + kindMismatch */
  irrelevant: number
  titleMismatch: number
  kindMismatch: number
  location: number
  kept: number
  verifiedRemote: number
  drops: Array<{ reason: FilterDropReason; title: string; company: string; url: string }>
}

/** Foreign cues in title/company/place/URL path always block Singapore searches. */
const FOREIGN_TO_SINGAPORE =
  /taguig|manila|philippines|jakarta|kuala lumpur|bangkok|ho chi minh|mumbai|bengaluru|bangalore|delhi|hyderabad|chennai|pune|islamabad|karachi|lahore|rawalpindi|pakistan|cape town|johannesburg|pretoria|durban|south africa|nairobi|lagos|cairo|london|manchester|berlin|munich|paris|amsterdam|netherlands|holland|rotterdam|utrecht|eindhoven|the hague|den haag|dublin|toronto|vancouver|montreal|sydney|melbourne|auckland|new york|san francisco|los angeles|chicago|seattle|austin|boston|miami|texas|california|united states|\busa\b|\buk\b|united kingdom|hong kong|tokyo|seoul|taipei|dubai|abu dhabi/i

/** Places that are never “multi-office fluff” — reject even when only in the description. */
const HARD_FOREIGN_IN_DESCRIPTION =
  /taguig|manila|philippines|jakarta|kuala lumpur|bangkok|ho chi minh|mumbai|bengaluru|bangalore|delhi|hyderabad|chennai|pune|islamabad|karachi|lahore|rawalpindi|pakistan|cape town|johannesburg|pretoria|durban|south africa|nairobi|lagos|cairo|netherlands|holland|rotterdam|utrecht|eindhoven|the hague|den haag/i

/** Hosts that already imply a Singapore listing without needing the word "Singapore" in the snippet. */
function isSingaporeBoardHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase()
    return (
      /mycareersfuture\.gov\.sg$/i.test(host) ||
      /internsg\.com$/i.test(host) ||
      /(?:^|\.)sg\.indeed\.com$/i.test(host) ||
      /(?:^|\.)indeed\.com\.sg$/i.test(host)
    )
  } catch {
    return false
  }
}

/** LinkedIn job posts discovered via a Singapore-scoped query often omit the city in the snippet. */
function isLinkedInJobView(url: string): boolean {
  return /linkedin\.com\/jobs\/view/i.test(url || '')
}

/**
 * Query variants for common fields so web/board search is not stuck on one phrase.
 * Keeps junk-title filters intact — only widens discovery.
 */
export function fieldSearchVariants(
  field: string,
  kind: 'job' | 'internship' = 'job'
): string[] {
  const base = field.trim() || 'software engineering'
  const out: string[] = [base]
  if (/software\s+engineer/i.test(base)) {
    out.push(
      'software engineer',
      'software developer',
      'SWE',
      'backend engineer',
      'full stack developer',
      'frontend engineer'
    )
    if (kind === 'internship') {
      out.push('SWE intern', 'software engineer intern', 'software engineering intern')
    }
  } else if (/data\s+scien/i.test(base) || /^data\s+science$/i.test(base)) {
    out.push(
      'data scientist',
      'data science',
      'data analyst',
      'machine learning engineer',
      'ML engineer',
      'MLOps engineer',
      'applied scientist'
    )
    if (kind === 'internship') {
      out.push('data science intern', 'data scientist intern', 'data analyst intern', 'ML intern')
    }
  } else if (/\bswe\b/i.test(base)) {
    out.push(
      'software engineer',
      'software developer',
      'SWE',
      'backend engineer',
      'full stack developer'
    )
  } else if (/product\s+manag|\bpm\b/i.test(base)) {
    out.push('product manager', 'product management', 'PM', 'associate product manager')
  } else if (/data\s+analy/i.test(base)) {
    out.push('data analyst', 'business analyst', 'analytics', 'data scientist')
    if (kind === 'internship') {
      out.push('data analyst intern', 'analytics intern')
    }
  } else if (/machine\s+learning|\bml\s+engineer/i.test(base)) {
    out.push('machine learning engineer', 'ML engineer', 'data scientist', 'MLOps')
    if (kind === 'internship') {
      out.push('ML intern', 'machine learning intern')
    }
  }
  return [...new Set(out.map((item) => item.trim()).filter(Boolean))]
}

/** Location cues from title/description such as "Job in Islamabad". */
export function locationHintFromText(title: string, description = ''): string {
  const hay = `${title}\n${description}`
  const patterns = [
    /\b(?:job|role|internship|position|vacancy)\s+in\s+([A-Z][A-Za-z .'-]{2,40})/i,
    /\bbased in\s+([A-Z][A-Za-z .'-]{2,40})/i,
    /\blocation\s*[:\-–]\s*([A-Z][A-Za-z .'-]{2,40})/i,
  ]
  for (const pattern of patterns) {
    const match = hay.match(pattern)
    const place = match?.[1]?.replace(/\s+/g, ' ').trim()
    if (!place || place.length < 2 || place.length > 48) continue
    // Reject description crumbs that leaked after "Location:".
    if (/\b(?:office|campus|the crit|criteria|responsib)\b/i.test(place)) continue
    if (!/^[A-Za-z .,'()-]+$/.test(place)) continue
    return place
  }
  return ''
}

function locationCoreEvidence(candidate: JobCandidate): string {
  // Exclude URL hosts so glassdoor.sg does not count as a Singapore signal.
  // Include company + URL path so "… Job in Islamabad" / /islamabad/ still hard-fail.
  let urlPath = ''
  try {
    const parsed = new URL(candidate.url || '')
    urlPath = `${parsed.pathname} ${parsed.search}`
  } catch {
    urlPath = candidate.url || ''
  }
  return `${candidate.location || ''} ${candidate.title || ''} ${candidate.company || ''} ${urlPath}`
}

function locationTextEvidence(candidate: JobCandidate): string {
  return `${locationCoreEvidence(candidate)} ${candidate.description || ''}`
}

function hasSingaporeSignal(candidate: JobCandidate): boolean {
  const core = locationCoreEvidence(candidate)
  if (/\bsingapore\b|\bsg\b/i.test(core)) return true
  if (/\bsingapore\b|\bsg\b/i.test(candidate.description || '')) return true
  return isSingaporeBoardHost(candidate.url || '')
}

function foreignBlocksSingapore(candidate: JobCandidate): boolean {
  const core = locationCoreEvidence(candidate)
  const description = candidate.description || ''
  // Title / company / place / URL path foreign cues always reject.
  if (FOREIGN_TO_SINGAPORE.test(core)) return true
  // Hard foreign cities in the body still reject (Islamabad / Cape Town / Netherlands leaks).
  if (HARD_FOREIGN_IN_DESCRIPTION.test(description)) return true
  // Soft multi-office fluff ("offices in London") only rejects when there is no SG signal.
  if (FOREIGN_TO_SINGAPORE.test(description) && !hasSingaporeSignal(candidate)) {
    return true
  }
  return false
}

export function locationFitsPoll(
  candidate: JobCandidate,
  poll: JobPoll,
  options: {
    allowRemote?: boolean
    scope?: LocationWidenScope
    cityAliases?: string[]
    maxKm?: number
    search?: ResolvedLocation
  } = {}
): boolean {
  const wanted = (poll.location || '').trim()
  if (!wanted || wantsRemoteSearch(poll)) return true
  const inferred = locationHintFromText(candidate.title, candidate.description)
  const place = normalizeListingLocation(
    (candidate.location || inferred || '').replace(/^Not remote:\s*/i, '')
  )
  const withPlace = { ...candidate, location: place }
  const sgWanted =
    /\bsingapore\b|\bsg\b/i.test(wanted) || options.search?.countryCode === 'SG'
  const scope = options.scope || (options.allowRemote ? 'remote' : 'country')

  if (sgWanted && foreignBlocksSingapore(withPlace) && scope !== 'remote') return false

  // Singapore city searches: dedicated ATS / LinkedIn without a parsed place still count as SG.
  if (sgWanted && (!place || /^see listing$/i.test(place)) && scope === 'city') {
    if (hasSingaporeSignal(withPlace)) return true
    const url = candidate.url || ''
    if (
      (isPreferredAtsHost(url) || isLinkedInJobView(url) || isSingaporeBoardHost(url)) &&
      !foreignBlocksSingapore(withPlace)
    ) {
      return true
    }
  }

  const listingCoords =
    typeof candidate.latitude === 'number' && typeof candidate.longitude === 'number'
      ? { latitude: candidate.latitude, longitude: candidate.longitude }
      : null

  return listingFitsLocationTier({
    listingLocation: place,
    verifiedRemote: candidate.verifiedRemote,
    wanted,
    options: {
      allowRemote: options.allowRemote || scope === 'remote',
      scope,
      cityAliases: options.cityAliases,
      maxKm: options.maxKm,
      search: options.search,
      listingCoords,
    },
  })
}

/** Keep listings that match the requested internship vs job kind. */
export function listingKindFitsPoll(candidate: JobCandidate, poll: JobPoll): boolean {
  const inferred =
    inferListingJobType({
      title: candidate.title,
      description: candidate.description,
      declared: candidate.jobType,
      pollKind: poll.kind,
    }) || candidate.jobType || ''
  const normalized = String(inferred).toLowerCase().replace(/[\s-]+/g, '_')
  const title = candidate.title || ''
  const clearlyIntern = /\b(?:intern(?:ship)?|trainee|attachment|shadowing)\b/i.test(
    `${title} ${candidate.description || ''}`
  )
  const clearlyFullTime =
    /\b(?:full[\s-]?time|permanent|experienced hire)\b/i.test(
      `${title} ${candidate.description || ''}`
    ) && !clearlyIntern

  if (poll.kind === 'internship') {
    if (clearlyFullTime && !clearlyIntern) return false
    if (normalized.includes('full_time') && clearlyFullTime && !clearlyIntern) return false
    if (
      clearlyIntern ||
      normalized.includes('intern') ||
      normalized === 'internship' ||
      // Soft keep when boards omit type but the poll asked for internship and title is junior-friendly.
      (/\b(?:junior|graduate|entry|intern)\b/i.test(title) && !clearlyFullTime)
    ) {
      return true
    }
    // Ambiguous "Software Engineer" on InternSG / MCF / ATS hosts: keep for internship polls.
    const url = candidate.url || ''
    if (
      !clearlyFullTime &&
      (isPreferredAtsHost(url) ||
        isSingaporeBoardHost(url) ||
        /(?:internsg\.com|mycareersfuture\.gov\.sg)/i.test(url))
    ) {
      return !/\b(?:senior|staff|principal|lead|director|manager|mid[\s-]?senior)\b/i.test(title)
    }
    return false
  }

  // Job / full-time search: drop obvious internship-only cards.
  if (clearlyIntern && !clearlyFullTime) return false
  if (normalized.includes('intern')) return false
  return true
}

function isGlassdoorUrl(url: string): boolean {
  try {
    return /glassdoor\./i.test(new URL(url).hostname)
  } catch {
    return /glassdoor\./i.test(url)
  }
}

function logFilterStages(label: string, stats: FilterStageStats): void {
  console.info(`[jobs.match] ${label}`, stats)
}

function buildCandidateFromExtract(
  base: {
    title: string
    company: string
    location: string
    url: string
    jobType: string | null
    source: string
    datePosted?: string
    validThrough?: string
    companyDomain?: string
    salary?: string
  },
  extracted: ExtractedListing,
  poll: JobPoll,
  snippetFallback = ''
): JobCandidate {
  let description = extracted.description
  if (!description || looksLikeAuthWall(description)) {
    description = cleanListingText(snippetFallback).slice(0, 500)
  }
  if (!description || looksLikeAuthWall(description)) {
    description = cleanListingText(extracted.title || base.title)
  }

  const pollRemote = wantsRemoteSearch(poll)
  const title = listingDisplayTitle(cleanListingText(extracted.title || base.title))
  const inferredPlace = locationHintFromText(title, description)
  const resolved = resolveCandidateLocation({
    location: extracted.location || base.location || inferredPlace || '',
    description,
    title,
    jsonLdRemote: extracted.remote === true,
    locationFromJsonLd: extracted.locationFromJsonLd === true,
    pollWantsRemote: pollRemote,
  })
  const company = cleanListingText(
    resolveCandidateCompany({
      company: base.company,
      title,
      extracted: extracted.company,
      url: base.url,
    })
  )

  let location = resolved.location || inferredPlace || ''
  // Re-validate: never keep description prose as a place label.
  if (location && !isPlausibleLocation(location, { fromJsonLd: extracted.locationFromJsonLd === true })) {
    location = extractKnownPlace(location) || ''
  }
  const sgWanted = /\bsingapore\b|\bsg\b/i.test(poll.location || '')
  if (
    sgWanted &&
    (!location ||
      /^see listing$/i.test(location) ||
      /^remote$/i.test(location) ||
      !isPlausibleLocation(location))
  ) {
    const provisional: JobCandidate = {
      title,
      company,
      location: location || '',
      description,
      url: base.url,
      jobType: base.jobType,
      source: base.source,
    }
    if (
      hasSingaporeSignal(provisional) ||
      isPreferredAtsHost(base.url || '') ||
      isLinkedInJobView(base.url || '') ||
      isSingaporeBoardHost(base.url || '')
    ) {
      location = 'Singapore'
    }
  }

  const datePosted =
    extracted.datePosted ||
    base.datePosted ||
    extractPostedDateIso({ description, title, datePosted: base.datePosted }) ||
    undefined

  return {
    title,
    company,
    location,
    description,
    url: base.url,
    jobType: inferListingJobType({
      title,
      description,
      declared: base.jobType,
      pollKind: poll.kind,
    }),
    source: base.source,
    verifiedRemote: resolved.verifiedRemote,
    datePosted,
    validThrough: extracted.validThrough || base.validThrough,
    companyDomain: extracted.companyDomain || base.companyDomain,
    salary: extracted.salary || base.salary,
  }
}

/** Prefer body/title employment cues over a stale "internship" poll default. */
export function inferListingJobType(input: {
  title: string
  description?: string
  declared?: string | null
  pollKind?: string | null
}): string | null {
  const title = input.title || ''
  const hay = `${title} ${input.description || ''}`
  const declared = (input.declared || '').toLowerCase()
  const titleLooksIntern = /\b(?:intern(?:ship)?|trainee|attachment|shadowing)\b/i.test(title)
  const bodyLooksIntern = /\b(?:intern(?:ship)?|trainee|attachment|shadowing)\b/i.test(
    input.description || ''
  )
  const titleLooksFullRole =
    /\b(?:engineer|developer|scientist|analyst|manager|specialist|designer)\b/i.test(title) &&
    !titleLooksIntern
  const fullTime =
    (/\b(?:full[\s-]?time|permanent|experienced hire|mid[\s-]?senior|senior (?:engineer|developer|analyst|manager))\b/i.test(
      hay
    ) ||
      (titleLooksFullRole && !bodyLooksIntern && !titleLooksIntern)) &&
    !titleLooksIntern &&
    !(bodyLooksIntern && !/\b(?:full[\s-]?time|permanent)\b/i.test(hay))
  if (fullTime && (/\b(?:full[\s-]?time|permanent|experienced)\b/i.test(hay) || titleLooksFullRole)) {
    // Title is a regular role (e.g. DSO Information Systems Engineer) — not an internship.
    if (!titleLooksIntern) return 'full_time'
  }
  if (titleLooksIntern || bodyLooksIntern) return 'internship'
  if (declared.includes('intern')) {
    // Declared internship from a board/poll default but the copy reads permanent.
    if (/\b(?:full[\s-]?time|permanent)\b/i.test(hay) || (titleLooksFullRole && !titleLooksIntern)) {
      return 'full_time'
    }
    return 'internship'
  }
  if (declared.includes('full')) return 'full_time'
  if (declared.includes('part')) return 'part_time'
  if (declared.includes('contract')) return 'contract'
  if (input.pollKind === 'internship') return 'internship'
  if (input.pollKind === 'job') return 'full_time'
  return input.declared || null
}

function listingToCandidate(job: JobListing, poll: JobPoll): JobCandidate {
  const extracted = extractListingContent(job.description || '', {
    snippet: job.description || '',
    title: job.title,
  })
  // Jobicy is a remote-jobs board. Other boards need body/TELECOMMUTE evidence.
  if (
    extracted.remote == null &&
    (job.source === 'jobicy' ||
      (job.workplace === 'remote' &&
        /\b(remote|work[\s-]?from[\s-]?home|wfh|telecommute|fully remote)\b/i.test(
          `${job.description || ''} ${job.location || ''}`
        ) &&
        !/\b(?:hybrid|on[\s-]?site|in[\s-]?office)\b/i.test(`${job.description || ''} ${job.location || ''}`)))
  ) {
    extracted.remote = true
  }
  return buildCandidateFromExtract(
    {
      title: job.title,
      company: job.company,
      location: job.location || '',
      url: job.url,
      jobType: job.jobType,
      source: job.source,
      datePosted: job.postedDate || undefined,
    },
    extracted,
    poll,
    job.description || ''
  )
}

function webToCandidate(
  item: { title: string; url: string; content: string },
  poll: JobPoll
): JobCandidate {
  const url = canonicalizeListingUrl(item.url) || item.url
  const extracted = extractListingContent('', {
    snippet: item.content || '',
    title: item.title,
  })
  const company =
    resolveCandidateCompany({
      extracted: extracted.company,
      title: item.title,
      company:
        employerFromInternSgUrl(url) ||
        employerFromGlassdoorUrl(url) ||
        employerFromLinkedInUrl(url),
      url,
    }) || ''
  return buildCandidateFromExtract(
    {
      title: item.title,
      company,
      location: '',
      url,
      jobType: poll.kind,
      source: 'web',
    },
    { ...extracted, company: company || extracted.company },
    poll,
    item.content || ''
  )
}

/** Prefer ATS / verified sources; keep at most 2 Glassdoor cards. */
export function capGlassdoorCandidates<T extends { url: string }>(items: T[], maxGlassdoor = 2): T[] {
  let glassdoorKept = 0
  const out: T[] = []
  for (const item of items) {
    if (isGlassdoorUrl(item.url)) {
      if (glassdoorKept >= maxGlassdoor) continue
      glassdoorKept += 1
    }
    out.push(item)
  }
  return out
}

function applyEnrichment(candidate: JobCandidate, extracted: ExtractedListing, poll: JobPoll): JobCandidate {
  // Prefer structured location from the page; keep prior known place when enrich finds none.
  const priorLocation = candidate.location.startsWith('Not remote:')
    ? candidate.location.replace(/^Not remote:\s*/i, '')
    : candidate.location
  const company = resolveCandidateCompany({
    extracted: extracted.company,
    company: candidate.company,
    title: extracted.title || candidate.title,
    url: candidate.url,
  })
  const merged: ExtractedListing = {
    ...extracted,
    location: extracted.location || priorLocation || undefined,
    locationFromJsonLd: extracted.locationFromJsonLd,
    // Prefer page TELECOMMUTE / body remote; keep board remote only when enrich did not contradict.
    remote:
      extracted.remote === true
        ? true
        : extracted.remote === false
          ? false
          : candidate.verifiedRemote && candidate.source === 'jobicy'
            ? true
            : extracted.remote,
    company,
    title: extracted.title || candidate.title,
  }
  const built = buildCandidateFromExtract(
    {
      title: candidate.title,
      company: candidate.company,
      location: priorLocation,
      url: candidate.url,
      jobType: candidate.jobType,
      source: candidate.source,
      datePosted: candidate.datePosted,
      validThrough: candidate.validThrough,
      companyDomain: candidate.companyDomain || extracted.companyDomain,
    },
    { ...merged, companyDomain: extracted.companyDomain || candidate.companyDomain },
    poll,
    candidate.description
  )
  return {
    ...built,
    company: displayCompanyName(built.company) || built.company,
    location: normalizeListingLocation(built.location || ''),
    latitude: candidate.latitude,
    longitude: candidate.longitude,
    locationTier: candidate.locationTier,
  }
}

function pushDrop(
  stats: FilterStageStats,
  reason: FilterDropReason,
  candidate: Pick<JobCandidate, 'title' | 'company' | 'url'>
): void {
  if (stats.drops.length < 24) {
    stats.drops.push({
      reason,
      title: (candidate.title || '').slice(0, 80),
      company: (candidate.company || '').slice(0, 40),
      url: (candidate.url || '').slice(0, 120),
    })
  }
}

export function filterCandidatesWithStats(
  candidates: JobCandidate[],
  poll: JobPoll,
  age: number | null | undefined,
  label = 'filter',
  options: {
    allowRemote?: boolean
    scope?: LocationWidenScope
    cityAliases?: string[]
    maxKm?: number
    search?: ResolvedLocation
    /** Soft-drop senior/lead when searching entry/internship. */
    preferJunior?: boolean
  } = {}
): { kept: JobCandidate[]; stats: FilterStageStats } {
  const stats: FilterStageStats = {
    input: candidates.length,
    notListing: 0,
    aggregator: 0,
    authWall: 0,
    closedStale: 0,
    youthSenior: 0,
    irrelevant: 0,
    titleMismatch: 0,
    kindMismatch: 0,
    location: 0,
    kept: 0,
    verifiedRemote: 0,
    drops: [],
  }
  const kept: JobCandidate[] = []
  for (const candidate of candidates) {
    if (!looksLikeJobListing(candidate)) {
      stats.notListing += 1
      pushDrop(stats, 'notListing', candidate)
      continue
    }
    const resolvedEmployer = resolveCompanyName({
      company: candidate.company,
      title: candidate.title,
      url: candidate.url,
    })
    // Empty / board employers on SERP or homepage chrome — never keep them as cards.
    // Real postings with a missing scrape can still resolve from title/URL.
    if (!resolvedEmployer || isJobBoardName(resolvedEmployer) || isUnknownCompany(resolvedEmployer)) {
      if (
        isAggregatorListingTitle(candidate.title) ||
        isBoardHomepageUrl(candidate.url) ||
        isJobBoardName(candidate.company) ||
        (!String(candidate.company || '').trim() &&
          (isAggregatorListingTitle(candidate.title) ||
            /jobs?\s+singapore|\|\s*[A-Za-z]/i.test(candidate.title)))
      ) {
        stats.notListing += 1
        pushDrop(stats, 'notListing', candidate)
        continue
      }
    }
    // Reject cards that still have no usable employer after title/URL resolve.
    // Keep dedicated ATS URLs — LinkedIn/Lever/Greenhouse often omit the scrape name.
    if (!resolvedEmployer && !isPreferredAtsHost(candidate.url) && !isDedicatedJobPostingUrl(candidate.url)) {
      stats.notListing += 1
      pushDrop(stats, 'notListing', candidate)
      continue
    }
    if (
      isAggregatorLanding(
        candidate.url,
        candidate.title,
        candidate.description,
        candidate.company
      )
    ) {
      stats.aggregator += 1
      pushDrop(stats, 'aggregator', candidate)
      continue
    }
    if (!titleMatchesPollField(candidate.title, poll.field)) {
      stats.titleMismatch += 1
      stats.irrelevant += 1
      pushDrop(stats, 'titleMismatch', candidate)
      continue
    }
    if (looksLikeAuthWall(candidate.description)) {
      stats.authWall += 1
      pushDrop(stats, 'authWall', candidate)
      continue
    }
    if (
      isClosedOrStaleListing({
        title: candidate.title,
        description: candidate.description,
        datePosted: candidate.datePosted,
        validThrough: candidate.validThrough,
      })
    ) {
      stats.closedStale += 1
      pushDrop(stats, 'closedStale', candidate)
      continue
    }
    if (
      !locationFitsPoll(candidate, poll, {
        allowRemote: options.allowRemote,
        scope: options.scope,
        cityAliases: options.cityAliases,
        maxKm: options.maxKm,
        search: options.search,
      })
    ) {
      stats.location += 1
      pushDrop(stats, 'location', candidate)
      continue
    }
    if (!listingKindFitsPoll(candidate, poll)) {
      stats.kindMismatch += 1
      stats.irrelevant += 1
      pushDrop(stats, 'kindMismatch', candidate)
      continue
    }
    if (
      shouldDropForYouthOrInternship(candidate, {
        age,
        kind: poll.kind,
        experience: poll.experience,
      })
    ) {
      stats.youthSenior += 1
      pushDrop(stats, 'youthSenior', candidate)
      continue
    }
    if (
      options.preferJunior &&
      isSeniorHeavyTitle(candidate.title) &&
      !/\b(?:junior|intern|graduate|entry|fresher|associate)\b/i.test(candidate.title)
    ) {
      stats.youthSenior += 1
      pushDrop(stats, 'youthSenior', candidate)
      continue
    }
    // Experience filter: mid searches drop director/VP/principal stacks.
    if (
      poll.experience === 'mid' &&
      /\b(?:director|vp|vice president|chief|head of|principal|staff)\b/i.test(candidate.title) &&
      !/\b(?:mid|ii\b|2\b|junior)\b/i.test(candidate.title)
    ) {
      stats.youthSenior += 1
      pushDrop(stats, 'youthSenior', candidate)
      continue
    }
    const inferredType = inferListingJobType({
      title: candidate.title,
      description: candidate.description,
      declared: candidate.jobType,
      pollKind: poll.kind,
    })
    kept.push(inferredType ? { ...candidate, jobType: inferredType } : candidate)
    if (candidate.verifiedRemote) stats.verifiedRemote += 1
  }
  stats.kept = kept.length
  logFilterStages(label, stats)
  if (stats.drops.length > 0) {
    console.info(`[jobs.match] ${label} drops`, stats.drops.slice(0, 12))
  }
  return { kept, stats }
}

function preferredExperience(poll: JobPoll, age: number | null | undefined): ExperienceLevel {
  if (poll.kind === 'internship' || (age != null && age < 18)) return 'entry'
  return poll.experience || 'any'
}

function isSeniorHeavyTitle(title: string): boolean {
  return /\b(?:senior|sr\.?|staff|principal|lead|manager|director|head of|vp|vice president|chief)\b/i.test(
    title || ''
  )
}

function experienceRankBoost(
  title: string,
  preferJunior: boolean,
  experience: ExperienceLevel = 'any'
): number {
  if (preferJunior || experience === 'entry') {
    if (/\b(?:intern|trainee|graduate|fresher|junior|entry|associate|early[\s-]?career|campus)\b/i.test(title)) {
      return 40
    }
    if (isSeniorHeavyTitle(title)) return -50
    return 10
  }
  if (experience === 'senior') {
    return isSeniorHeavyTitle(title) ? 25 : 0
  }
  // mid / any: student-first site — demote lead/manager stacks, lift junior/entry.
  if (isSeniorHeavyTitle(title)) {
    if (/\b(?:director|vp|vice president|chief|head of|principal)\b/i.test(title)) return -45
    if (/\b(?:staff|lead|manager|senior|sr\.?)\b/i.test(title)) return -32
  }
  if (/\b(?:intern|trainee|graduate|fresher|apprentice|junior|jr\.?|entry|associate|campus|early[\s-]?career)\b/i.test(title)) {
    return 28
  }
  if (/\b(?:mid[\s-]?level|ii\b|2\b)\b/i.test(title)) return 14
  if (/\b(?:software engineer|developer|sde)\b/i.test(title) && !isSeniorHeavyTitle(title)) return 12
  return 0
}

function dedupeCandidates(candidates: JobCandidate[]): JobCandidate[] {
  const seenUrl = new Set<string>()
  const seenRole = new Set<string>()
  let droppedUrl = 0
  let droppedRole = 0
  const samples: Array<{ reason: FilterDropReason; title: string; company: string; url: string }> = []
  const kept = candidates.filter((candidate) => {
    const urlKey = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
    const employer = resolveCandidateCompany({
      company: candidate.company,
      title: candidate.title,
      url: candidate.url,
    })
    const roleKey = sameRoleKey(listingDisplayTitle(candidate.title), employer)
    if (!candidate.url) return false
    if (seenUrl.has(urlKey)) {
      droppedUrl += 1
      if (samples.length < 8) {
        samples.push({
          reason: 'dedupeUrl',
          title: (candidate.title || '').slice(0, 80),
          company: (candidate.company || '').slice(0, 40),
          url: (candidate.url || '').slice(0, 120),
        })
      }
      return false
    }
    // Only collapse same-title cards when we know the employer; empty companies used to wipe volume.
    if (employer && seenRole.has(roleKey)) {
      droppedRole += 1
      if (samples.length < 8) {
        samples.push({
          reason: 'dedupeRole',
          title: (candidate.title || '').slice(0, 80),
          company: (candidate.company || '').slice(0, 40),
          url: (candidate.url || '').slice(0, 120),
        })
      }
      return false
    }
    seenUrl.add(urlKey)
    if (employer) seenRole.add(roleKey)
    return true
  })
  if (droppedUrl + droppedRole > 0) {
    console.info('[jobs.match] dedupe', {
      input: candidates.length,
      kept: kept.length,
      dedupeUrl: droppedUrl,
      dedupeRole: droppedRole,
      sample: samples,
    })
  }
  return kept
}

function rankCandidates(
  candidates: JobCandidate[],
  poll: JobPoll,
  age?: number | null
): JobCandidate[] {
  const pollRemote = wantsRemoteSearch(poll)
  const under18 = age != null && age < 18
  return [...candidates].sort((a, b) => {
    if (under18) {
      const youthDelta =
        under18ListingScore(`${b.title} ${b.description || ''}`) -
        under18ListingScore(`${a.title} ${a.description || ''}`)
      if (youthDelta !== 0) return youthDelta
    }
    if (pollRemote) {
      const remoteDelta = Number(Boolean(b.verifiedRemote)) - Number(Boolean(a.verifiedRemote))
      if (remoteDelta !== 0) return remoteDelta
    }
    const glassdoorDelta = Number(isGlassdoorUrl(a.url)) - Number(isGlassdoorUrl(b.url))
    if (glassdoorDelta !== 0) return glassdoorDelta
    return (
      listingSourceScore({
        url: b.url,
        title: b.title,
        source: b.source,
        description: b.description,
        datePosted: b.datePosted,
      }) -
      listingSourceScore({
        url: a.url,
        title: a.title,
        source: a.source,
        description: a.description,
        datePosted: a.datePosted,
      })
    )
  })
}

function applyRemoteHonesty(candidates: JobCandidate[], poll: JobPoll): JobCandidate[] {
  if (!wantsRemoteSearch(poll)) return candidates
  const remote = candidates.filter((candidate) => candidate.verifiedRemote)
  console.info('[jobs.match] remote honesty', {
    input: candidates.length,
    verifiedRemote: remote.length,
  })
  // Keep every verified remote result, even a single one (e.g. NTT DATA).
  if (remote.length >= Math.min(3, MATCH_CANDIDATE_FLOOR)) return remote
  if (remote.length > 0) {
    const labeled = candidates.filter((candidate) => !candidate.verifiedRemote)
    return [...remote, ...labeled]
  }
  return candidates
}

function relatedSearchQueries(poll: JobPoll): string[] {
  const field = poll.field.trim()
  if (!field) return []
  const variants = fieldSearchVariants(field, poll.kind)
  const base = variants[0]
  const alt = variants[1] || base
  const swe = variants[2] || alt
  const location = (poll.location || '').trim()
  const related =
    poll.kind === 'internship'
      ? [
          `${base} internship`,
          `${alt} intern`,
          `SWE intern ${location || 'Singapore'}`.trim(),
          `junior ${base}`,
          `${base} trainee`,
          `${base} internship ${location || 'Singapore'}`.trim(),
          `site:mycareersfuture.gov.sg ${alt} internship`,
          `site:linkedin.com/jobs/view ${swe} intern Singapore`,
          `"${alt}" internship (Singapore OR SG) (greenhouse OR lever OR careers)`,
        ]
      : [
          `junior ${base}`,
          `entry level ${base}`,
          `${alt} ${location || 'Singapore'}`.trim(),
          `${swe} ${location || 'Singapore'}`.trim(),
          `site:mycareersfuture.gov.sg ${alt}`,
          `site:linkedin.com/jobs/view ${alt} Singapore`,
          `"${alt}" (Singapore OR SG) (greenhouse OR lever OR mycareersfuture OR careers)`,
        ]
  const primary = pollToSearchQuery(poll).toLowerCase()
  return related.filter((query) => query.toLowerCase() !== primary)
}

function remoteSearchQueries(poll: JobPoll): string[] {
  const field = poll.field.trim()
  if (!field) return []
  const kind = poll.kind === 'internship' ? 'internship' : ''
  return [
    `${field} remote ${kind}`.trim(),
    `${field} work from home ${kind}`.trim(),
    `remote ${field} ${kind}`.trim(),
  ].filter(Boolean)
}

async function boardCandidates(
  poll: JobPoll,
  age: number | null | undefined,
  overrides: {
    query?: string
    location?: string
    workplace?: Workplace
    extraAdzunaPages?: number
  } = {}
): Promise<JobCandidate[]> {
  const experience = preferredExperience(poll, age)
  const workplace = overrides.workplace ?? poll.workplace
  const location =
    overrides.location !== undefined
      ? overrides.location
      : wantsRemoteSearch(poll)
        ? // Adzuna "where=Remote" is noisy; prefer keyword remote + empty where.
          workplace === 'remote' || /\bremote\b/i.test(poll.location)
          ? ''
          : poll.location
        : poll.location

  const env = jobSearchEnvFromProcess()
  const pollCountry = adzunaCountryFromLocation(poll.location)
  if (pollCountry) env.adzunaCountry = pollCountry

  const board = await searchLiveJobs(
    {
      query: overrides.query ?? pollToSearchQuery(poll),
      location,
      workplace,
      jobType: poll.kind === 'internship' ? 'internship' : 'any',
      experience,
      salaryMin: null,
      salaryMax: null,
      postedWithin: poll.postedWithin || 'any',
      page: 1,
    },
    {
      env,
      unpaged: true,
      extraAdzunaPages: overrides.extraAdzunaPages ?? 0,
      limit: 50,
      timeoutMs: 3000,
    }
  ).catch(() => null)

  if (!board?.jobs) return []
  const mapped = board.jobs.map((job) => listingToCandidate(job, poll))
  return filterCandidatesWithStats(mapped, poll, age, 'board').kept
}

function singaporeSiteQueries(poll: JobPoll): string[] {
  const variants = fieldSearchVariants(poll.field, poll.kind)
  const kind = poll.kind === 'internship' ? 'internship' : 'job'
  const f0 = variants[0]
  const f1 = variants[1] || f0
  const f2 = variants[2] || f1
  const queries = [
    `site:mycareersfuture.gov.sg ${f0} ${kind}`,
    `site:mycareersfuture.gov.sg ${f1} ${kind}`,
    `site:sg.indeed.com/viewjob ${f0} ${kind}`,
    `site:linkedin.com/jobs/view ${f1} ${kind} Singapore`,
    `site:linkedin.com/jobs/view ${f2} ${kind} Singapore`,
    `site:glassdoor.sg/job-listing ${f0}`,
    `site:internsg.com ${poll.kind === 'internship' ? 'SWE intern' : f0}`,
    `"${f0}" ${kind} Singapore (careers OR "apply now" OR greenhouse OR lever OR mycareersfuture)`,
    `"${f1}" Singapore (greenhouse OR lever OR mycareersfuture)`,
  ]
  if (poll.kind === 'internship') {
    queries.push(`site:internsg.com ${f1}`)
    queries.push(`"${f2}" intern Singapore (greenhouse OR lever)`)
  }
  return [...new Set(queries)]
}

async function searchOneWebQuery(
  webQuery: string,
  poll: JobPoll,
  perQueryHits: number,
  options: { allowTavily?: boolean; fetchImpl?: typeof fetch } = {}
): Promise<JobCandidate[]> {
  const allowTavily = options.allowTavily !== false && Boolean(process.env.TAVILY_API_KEY)
  if (allowTavily) {
    try {
      const web = await searchTavily(webQuery, perQueryHits)
      console.info('[jobs.match] tavily', { query: webQuery, hits: web.length, source: 'tavily' })
      return web.filter((item) => item.url).map((item) => webToCandidate(item, poll))
    } catch (error) {
      console.warn('[jobs.match] tavily failed', {
        query: webQuery,
        error: error instanceof Error ? error.message : error,
      })
    }
  }
  if (braveConfigured()) {
    try {
      const web = await searchBrave(webQuery, perQueryHits, { fetchImpl: options.fetchImpl })
      console.info('[jobs.match] brave', { query: webQuery, hits: web.length, source: 'brave' })
      return web.filter((item) => item.url).map((item) =>
        webToCandidate({ title: item.title, url: item.url, content: item.content }, poll)
      )
    } catch (error) {
      console.warn('[jobs.match] brave failed', {
        query: webQuery,
        error: error instanceof Error ? error.message : error,
      })
    }
  }
  try {
    const web = await searchDuckDuckGo(webQuery, perQueryHits)
    console.info('[jobs.match] ddg', { query: webQuery, hits: web.length, source: 'duckduckgo' })
    return web.filter((item) => item.url).map((item) => webToCandidate(item, poll))
  } catch {
    return []
  }
}

async function webCandidates(
  poll: JobPoll,
  age: number | null | undefined,
  query: string
): Promise<JobCandidate[]> {
  const remoteBits = wantsRemoteSearch(poll) ? 'remote OR "work from home"' : ''
  const isSingapore = /\bsingapore\b|\bsg\b/i.test(poll.location || '')
  const queries = isSingapore
    ? singaporeSiteQueries(poll)
    : [`${query} ${remoteBits} ${poll.location || ''} ${poll.kind} apply`.replace(/\s+/g, ' ').trim()]

  const batches = await Promise.all(
    queries.map((webQuery) => searchOneWebQuery(webQuery, poll, isSingapore ? 6 : 6))
  )
  const collected = batches.flat()
  const beforeDedupe = collected.length
  const deduped = dedupeCandidates(collected)
  console.info('[jobs.match] web-fetch', {
    location: poll.location,
    singapore: isSingapore,
    queries: queries.length,
    fetched: beforeDedupe,
    afterDedupe: deduped.length,
  })
  return filterCandidatesWithStats(deduped, poll, age, isSingapore ? 'web-singapore' : 'web').kept
}

/** Helpful next searches when match still returns nothing. */
export function emptyMatchSuggestions(poll: JobPoll): string[] {
  const field = poll.field.trim() || 'data analyst'
  const suggestions: string[] = []
  if (!wantsRemoteSearch(poll)) {
    suggestions.push('Try Remote')
  } else {
    suggestions.push('Broaden the location')
  }
  if (poll.kind === 'internship') {
    suggestions.push(`junior ${field}`, `${field} intern`)
  } else {
    suggestions.push(`junior ${field}`, `${field} intern`)
  }
  return suggestions
}

/** Map an empty-state chip label back onto the poll for a re-run. */
export function applySuggestionToPoll(poll: JobPoll, suggestion: string): JobPoll {
  const label = suggestion.trim()
  if (/^try remote$/i.test(label)) {
    return { ...poll, workplace: 'remote', location: 'Remote' }
  }
  if (/broaden the location/i.test(label)) {
    return { ...poll, location: '', workplace: 'any' }
  }
  const wantsIntern = /\bintern(?:ship)?\b/i.test(label)
  const field = label
    .replace(/^(?:junior|entry level)\s+/i, '')
    .replace(/\s+intern(?:ship)?$/i, '')
    .trim()
  return {
    ...poll,
    field: field || poll.field,
    kind: wantsIntern ? 'internship' : poll.kind,
    experience: /junior|entry|intern/i.test(label) ? 'entry' : poll.experience || 'any',
  }
}

function asCandidates(rows: Array<{
  title: string
  company: string
  location: string
  description: string
  url: string
  jobType: string | null
  source: string
  verifiedRemote?: boolean
  datePosted?: string
}>): JobCandidate[] {
  return rows.map((row) => {
    const mapped = displayCompanyName(row.company) || row.company
    return {
      title: row.title,
      company: mapped,
      location: normalizeListingLocation(row.location),
      description: row.description,
      url: row.url,
      jobType: row.jobType,
      source: row.source,
      verifiedRemote: row.verifiedRemote,
      datePosted: row.datePosted,
    }
  })
}

function sortByProximity(
  candidates: JobCandidate[],
  search: ResolvedLocation,
  preferJunior = false,
  experience: ExperienceLevel = 'any'
): JobCandidate[] {
  return [...candidates].sort((a, b) => {
    const scoreA =
      proximityScore({
        listingLocation: a.location,
        listingRemote: a.verifiedRemote,
        search,
        listingCoords:
          typeof a.latitude === 'number' && typeof a.longitude === 'number'
            ? { latitude: a.latitude, longitude: a.longitude }
            : null,
      }) + experienceRankBoost(a.title, preferJunior, experience)
    const scoreB =
      proximityScore({
        listingLocation: b.location,
        listingRemote: b.verifiedRemote,
        search,
        listingCoords:
          typeof b.latitude === 'number' && typeof b.longitude === 'number'
            ? { latitude: b.latitude, longitude: b.longitude }
            : null,
      }) + experienceRankBoost(b.title, preferJunior, experience)
    return scoreB - scoreA
  })
}

/** Geocode listing city hints with cache + modest concurrency. */
async function attachListingCoordinates(
  candidates: JobCandidate[],
  search: ResolvedLocation,
  fetchImpl: typeof fetch
): Promise<JobCandidate[]> {
  const uniqueCities = new Map<string, string>()
  for (const candidate of candidates) {
    const hint = extractListingCityHint(candidate.location || '')
    if (!hint) continue
    const key = hint.toLowerCase()
    if (!uniqueCities.has(key)) uniqueCities.set(key, hint)
  }
  const coordsByCity = new Map<string, { latitude: number; longitude: number }>()
  const cities = [...uniqueCities.entries()]
  const concurrency = 4
  for (let i = 0; i < cities.length; i += concurrency) {
    const batch = cities.slice(i, i + concurrency)
    await Promise.all(
      batch.map(async ([key, hint]) => {
        const geo = await geocodeLocation(hint, {
          fetchImpl,
          countryHint: search.countryCode,
        })
        if (geo && typeof geo.latitude === 'number' && typeof geo.longitude === 'number') {
          coordsByCity.set(key, { latitude: geo.latitude, longitude: geo.longitude })
        }
      })
    )
  }
  return candidates.map((candidate) => {
    const hint = extractListingCityHint(candidate.location || '')
    const coords = hint ? coordsByCity.get(hint.toLowerCase()) : undefined
    if (!coords) return candidate
    return { ...candidate, latitude: coords.latitude, longitude: coords.longitude }
  })
}

export async function gatherJobCandidates(
  poll: JobPoll,
  options: GatherJobCandidatesOptions = {}
): Promise<JobCandidate[]> {
  const detailed = await gatherJobCandidatesDetailed(poll, options)
  return detailed.candidates
}

export async function gatherJobCandidatesDetailed(
  poll: JobPoll,
  options: GatherJobCandidatesOptions = {}
): Promise<GatherJobCandidatesResult> {
  const age = options.age ?? null
  const query = pollToSearchQuery(poll)
  const pollRemote = wantsRemoteSearch(poll)
  const health = new SourceHealthLog()
  const fetchImpl = options.fetchImpl ?? fetch

  const location =
    options.resolvedLocation ||
    (await resolveSearchLocation({
      userLocation: poll.location,
      geo: options.geo,
      fetchImpl,
    }))

  // Prefer the resolved (possibly widened) label so village searches filter on district/state.
  let activeLocation: ResolvedLocation = location
  const locatedPoll: JobPoll = pollRemote
    ? poll
    : {
        ...poll,
        location: location.widened
          ? location.label
          : poll.location?.trim() || location.label,
      }

  const wantRemoteFeeds =
    pollRemote || locatedPoll.workplace === 'remote' || locatedPoll.workplace === 'any'

  // Primary layer: keyless structured sources (ATS, MCF, Remotive, Himalayas, Arbeitnow) + keyed boards.
  const [ats, mcf, remotive, himalayas, arbeitnow, board] = await Promise.all([
    fetchAtsSeedCandidates(locatedPoll, activeLocation, { fetchImpl, health }),
    fetchMyCareersFutureCandidates(locatedPoll, activeLocation, { fetchImpl, health }),
    wantRemoteFeeds
      ? fetchRemotiveCandidates(locatedPoll, { fetchImpl, health, search: activeLocation })
      : Promise.resolve([]),
    wantRemoteFeeds || activeLocation.countryCode === 'IN'
      ? fetchHimalayasCandidates(locatedPoll, activeLocation, { fetchImpl, health })
      : Promise.resolve([]),
    wantRemoteFeeds || activeLocation.countryCode === 'IN'
      ? fetchArbeitnowCandidates(locatedPoll, activeLocation, { fetchImpl, health })
      : Promise.resolve([]),
    health.track('adzuna', 'keyed', () =>
      boardCandidates(locatedPoll, age, {
        workplace: pollRemote ? 'remote' : locatedPoll.workplace,
        location: pollRemote ? '' : locatedPoll.location,
      })
    ),
  ])

  let primaryPool = dedupeCandidates([
    ...asCandidates(ats),
    ...asCandidates(mcf),
    ...asCandidates(remotive),
    ...asCandidates(himalayas),
    ...asCandidates(arbeitnow),
    ...board,
  ])

  // Geocode listing cities so radius tiers and proximity ranking can fire.
  primaryPool = await attachListingCoordinates(primaryPool, activeLocation, fetchImpl)

  const preferJunior =
    locatedPoll.kind === 'internship' ||
    preferredExperience(locatedPoll, age) === 'entry' ||
    (age != null && age < 18)
  const experienceLevel = preferredExperience(locatedPoll, age)

  // Progressive location widen: city → radius → district → state → country → remote.
  // Each step keeps ONLY its own tier; first step that meets the floor wins.
  const candidateFloor = locatedPoll.kind === 'internship' ? 8 : MATCH_CANDIDATE_FLOOR
  const widenSteps = pollRemote
    ? [
        {
          scope: 'remote' as const,
          matchLocation: '',
          allowRemote: true,
          note: null,
          label: activeLocation.label,
        },
      ]
    : buildLocationWidenSteps(activeLocation)

  let collected: JobCandidate[] = []
  let workingPoll = locatedPoll
  let activeTier: LocationWidenScope[] = []
  let kindNote: string | null = null
  const originalPlace =
    activeLocation.originalPlace || activeLocation.city || activeLocation.raw || 'here'
  const seenUrls = new Set<string>()

  for (const step of widenSteps) {
    const stepPoll: JobPoll = {
      ...locatedPoll,
      location: step.matchLocation || locatedPoll.location,
    }
    const filtered = filterCandidatesWithStats(
      primaryPool,
      stepPoll,
      age,
      `primary-${step.scope}`,
      {
        allowRemote: step.allowRemote,
        scope: step.scope,
        cityAliases: step.cityAliases || cityAliasesFor(originalPlace),
        maxKm: step.maxKm,
        search: activeLocation,
        preferJunior,
      }
    ).kept

    // Remote step: only keep when results are actually remote (avoid SG local + false note).
    const tierKept =
      step.scope === 'remote'
        ? filtered.filter((c) => c.verifiedRemote || /\bremote\b/i.test(c.location || ''))
        : filtered

    // Each step only ADDS listings not already taken by a tighter tier.
    let fresh = tierKept.filter((candidate) => {
      const key = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
      if (!key || seenUrls.has(key)) return false
      return true
    })
    if (fresh.length === 0) continue

    // Broad tiers: only top up to the floor (+ small buffer), ranked by proximity —
    // do not dump the entire state/national pool (that caused identical result sets).
    if (step.scope === 'state' || step.scope === 'country' || step.scope === 'remote') {
      const needed = Math.max(candidateFloor - collected.length, 0)
      const budget =
        collected.length === 0
          ? candidateFloor + 4
          : Math.max(needed, 0) + (needed > 0 ? 4 : 0)
      if (budget <= 0) break
      fresh = sortByProximity(fresh, activeLocation, preferJunior, experienceLevel).slice(
        0,
        budget
      )
    }

    for (const candidate of fresh) {
      const key = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
      if (key) seenUrls.add(key)
    }

    const tagged = fresh.map((c) => ({ ...c, locationTier: step.scope }))
    collected = [...collected, ...tagged]
    workingPoll = stepPoll
    activeTier = [...activeTier, step.scope]

    if (step.scope === 'city' && activeTier.length === 1) {
      activeLocation = {
        ...activeLocation,
        widenNote: undefined,
        widened: Boolean(activeLocation.originalPlace),
        label: step.label,
      }
    } else if (step.scope === 'radius') {
      const withKm = tagged.map((c) => ({
        location: c.location,
        km:
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number' &&
          typeof activeLocation.latitude === 'number' &&
          typeof activeLocation.longitude === 'number'
            ? distanceBetweenKm(
                { latitude: activeLocation.latitude, longitude: activeLocation.longitude },
                { latitude: c.latitude, longitude: c.longitude }
              )
            : null,
      }))
      activeLocation = {
        ...activeLocation,
        widened: true,
        widenNote: nearestPlaceNote(originalPlace, withKm),
        label: step.label,
      }
    } else if (step.scope === 'remote') {
      // Only claim remote when this step actually contributed remote rows.
      if (step.note && tagged.length > 0) {
        activeLocation = {
          ...activeLocation,
          widened: true,
          widenNote: step.note,
          label: step.label,
        }
      }
    } else if (step.note) {
      const hadTighter =
        activeTier.some((tier) => tier === 'city' || tier === 'radius' || tier === 'district') &&
        step.scope !== 'city'
      const cityCount = collected.filter((row) => row.locationTier === 'city').length
      const truthfulNote =
        hadTighter && cityCount > 0 && (step.scope === 'state' || step.scope === 'country')
          ? `Only ${cityCount} role${cityCount === 1 ? '' : 's'} in ${originalPlace}; showing more across ${step.matchLocation}`
          : step.note
      activeLocation = {
        ...activeLocation,
        widened: true,
        widenNote: truthfulNote,
        label: step.label,
      }
    }

    if (collected.length >= candidateFloor) break
  }

  // India internship dead-end: fall back to entry-level / junior roles with a clear note.
  // Internship ATS fetches drop regular jobs, so re-pull a job-kind pool before filtering.
  if (
    locatedPoll.kind === 'internship' &&
    activeLocation.countryCode === 'IN' &&
    collected.length < Math.min(4, candidateFloor)
  ) {
    const entryPoll: JobPoll = { ...locatedPoll, kind: 'job', experience: 'entry' }
    const [fallbackAts, fallbackHimalayas, fallbackArbeitnow] = await Promise.all([
      fetchAtsSeedCandidates(entryPoll, activeLocation, { fetchImpl, health }).then(asCandidates),
      fetchHimalayasCandidates(entryPoll, activeLocation, { fetchImpl, health }).then(asCandidates),
      fetchArbeitnowCandidates(entryPoll, activeLocation, { fetchImpl, health }).then(asCandidates),
    ])
    let fallbackPool = dedupeCandidates([
      ...primaryPool,
      ...fallbackAts,
      ...fallbackHimalayas,
      ...fallbackArbeitnow,
    ])
    fallbackPool = await attachListingCoordinates(fallbackPool, activeLocation, fetchImpl)

    const tryFallback = (preferJuniorHard: boolean, pool: JobCandidate[]) => {
      const seenFallback = new Set<string>()
      let fallback: JobCandidate[] = []
      let fallbackTiers: LocationWidenScope[] = []
      let fallbackNote: string | null = null
      let fallbackLabel = activeLocation.label
      for (const step of widenSteps) {
        const filtered = filterCandidatesWithStats(
          pool,
          { ...entryPoll, location: step.matchLocation || entryPoll.location },
          age,
          `internship-fallback-${preferJuniorHard ? 'junior' : 'soft'}-${step.scope}`,
          {
            allowRemote: step.allowRemote,
            scope: step.scope,
            cityAliases: step.cityAliases || cityAliasesFor(originalPlace),
            maxKm: step.maxKm,
            search: activeLocation,
            preferJunior: preferJuniorHard,
          }
        ).kept
        let tierKept =
          step.scope === 'remote'
            ? filtered.filter((c) => c.verifiedRemote || /\bremote\b/i.test(c.location || ''))
            : filtered
        tierKept = tierKept.filter((candidate) => {
          const key = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
          if (!key || seenFallback.has(key)) return false
          seenFallback.add(key)
          return true
        })
        if (step.scope === 'country' || step.scope === 'remote') {
          const needed = Math.max(candidateFloor - fallback.length, 0)
          const budget = needed + (needed > 0 ? 4 : 0)
          if (budget <= 0) break
          tierKept = sortByProximity(tierKept, activeLocation, true, 'entry').slice(0, budget)
        }
        if (tierKept.length === 0) continue
        fallback = [
          ...fallback,
          ...tierKept.map((c) => ({ ...c, locationTier: step.scope })),
        ]
        fallbackTiers = [...fallbackTiers, step.scope]
        if (step.scope !== 'city' && step.note) {
          fallbackNote = step.note
          fallbackLabel = step.label
        }
        if (fallback.length >= Math.min(3, candidateFloor)) break
      }
      return { fallback, fallbackTiers, fallbackNote, fallbackLabel }
    }

    let { fallback, fallbackTiers, fallbackNote, fallbackLabel } = tryFallback(true, fallbackPool)
    if (fallback.length < 3) {
      ;({ fallback, fallbackTiers, fallbackNote, fallbackLabel } = tryFallback(false, fallbackPool))
    }
    if (fallback.length > 0) {
      const internLike = (title: string) => {
        if (/\b(?:intern|internship|trainee|graduate|fresher|apprentice)\b/i.test(title)) return 60
        if (/\b(?:junior|jr\.?|entry|associate|campus|early[\s-]?career)\b/i.test(title)) return 30
        if (isSeniorHeavyTitle(title)) return -50
        return 0
      }
      collected = sortByProximity(fallback, activeLocation, true, 'entry')
        .sort((a, b) => internLike(b.title) - internLike(a.title))
        .slice(0, 12)
      kindNote =
        'Few public internships matched; showing entry-level and junior roles instead.'
      workingPoll = entryPoll
      activeTier = fallbackTiers.length > 0 ? fallbackTiers : activeTier
      const noteParts = [fallbackNote, kindNote]
        .filter(Boolean)
        .map((part) => String(part).trim().replace(/[.。]\s*$/, ''))
      activeLocation = {
        ...activeLocation,
        widened: Boolean(fallbackNote) || activeLocation.widened,
        widenNote: noteParts.length > 0 ? `${noteParts.join('. ')}.` : kindNote,
        label: fallbackLabel || activeLocation.label,
      }
    }
  }

  console.info('[jobs.match] sources', {
    ats: ats.length,
    mcf: mcf.length,
    remotive: remotive.length,
    himalayas: himalayas.length,
    arbeitnow: arbeitnow.length,
    board: board.length,
    location: activeLocation.label,
    country: activeLocation.countryCode,
    widenNote: activeLocation.widenNote || null,
    hasAdzuna: Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_API_KEY),
    hasTavily: Boolean(process.env.TAVILY_API_KEY) && !options.skipTavily,
    hasJooble: Boolean(process.env.JOOBLE_API_KEY),
    hasBrave: braveConfigured(),
  })
  health.log()

  let verifiedRemoteCount = collected.filter((candidate) => candidate.verifiedRemote).length
  console.info('[jobs.match] after primary pass', {
    count: collected.length,
    verifiedRemote: verifiedRemoteCount,
  })
  options.onPrimary?.(
    applyRemoteHonesty(
      sortByProximity(
        rankCandidates(collected, workingPoll, age),
        activeLocation,
        preferJunior,
        experienceLevel
      ),
      workingPoll
    ),
    activeLocation
  )

  if (pollRemote && verifiedRemoteCount === 0) {
    const [remoteBoard, remoteRemotive] = await Promise.all([
      boardCandidates(locatedPoll, age, {
        query: `${locatedPoll.field} remote`,
        location: '',
        workplace: 'remote',
        extraAdzunaPages: 1,
      }),
      fetchRemotiveCandidates(locatedPoll, { fetchImpl, health }),
    ])
    collected = filterCandidatesWithStats(
      dedupeCandidates([
        ...collected,
        ...remoteBoard,
        ...asCandidates(remoteRemotive),
      ]),
      locatedPoll,
      age,
      'remote-widen'
    ).kept
    verifiedRemoteCount = collected.filter((candidate) => candidate.verifiedRemote).length
  }

  // Sparse widen on keyed boards / related queries — still no Tavily yet.
  if (collected.length < candidateFloor) {
    const related = relatedSearchQueries(locatedPoll).slice(0, locatedPoll.kind === 'internship' ? 4 : 3)
    const variants = fieldSearchVariants(locatedPoll.field, locatedPoll.kind)
    const altField = variants[1] || locatedPoll.field
    const sweField = variants[2] || altField
    const widen = await Promise.all([
      boardCandidates(locatedPoll, age, {
        extraAdzunaPages: locatedPoll.kind === 'internship' ? 2 : 1,
        query:
          locatedPoll.kind === 'internship' ? `${altField} internship` : `junior ${altField}`,
      }),
      boardCandidates(locatedPoll, age, {
        query: locatedPoll.kind === 'internship' ? `${sweField} intern` : sweField,
        location: pollRemote || !locatedPoll.location.trim() ? '' : locatedPoll.location,
        workplace: pollRemote ? 'remote' : locatedPoll.workplace,
      }),
      fetchAtsSeedCandidates(
        { ...locatedPoll, field: altField },
        activeLocation,
        { fetchImpl, health }
      ).then(asCandidates),
      ...related.map((relatedQuery) =>
        boardCandidates(locatedPoll, age, {
          query: relatedQuery,
          location: pollRemote || !locatedPoll.location.trim() ? '' : locatedPoll.location,
          workplace: pollRemote ? 'remote' : locatedPoll.workplace,
        })
      ),
    ])
    const widenedPool = dedupeCandidates([...collected, ...widen.flat()])
    const structuredKept = filterCandidatesWithStats(
      widenedPool,
      locatedPoll,
      age,
      'structured-widen',
      {
        scope: (activeTier[activeTier.length - 1] || 'country') as LocationWidenScope,
        allowRemote: activeTier.includes('remote') || pollRemote,
        cityAliases: cityAliasesFor(originalPlace),
        search: activeLocation,
        preferJunior,
      }
    ).kept
    collected = structuredKept.map((candidate) => ({
      ...candidate,
      locationTier:
        candidate.locationTier || activeTier[activeTier.length - 1] || 'country',
    }))
  }

  // Gap-filler: Tavily / Brave / DDG only when structured sources are still thin.
  const allowTavily = !options.skipTavily && Boolean(process.env.TAVILY_API_KEY)
  if (collected.length < candidateFloor) {
    const gapQueries = [
      query,
      ...relatedSearchQueries(locatedPoll).slice(0, 2),
    ].filter(Boolean)
    const webBatches = await Promise.all(
      gapQueries.map(async (webQuery) => {
        return health.track(
          allowTavily ? 'tavily' : braveConfigured() ? 'brave' : 'duckduckgo',
          allowTavily ? 'gap-filler' : braveConfigured() ? 'gap-filler' : 'fallback',
          () =>
            searchOneWebQuery(webQuery, locatedPoll, 6, {
              allowTavily,
              fetchImpl,
            })
        )
      })
    )
    collected = filterCandidatesWithStats(
      dedupeCandidates([...collected, ...webBatches.flat()]),
      locatedPoll,
      age,
      'gap-filler'
    ).kept
    console.info('[jobs.match] after gap-filler', { count: collected.length, tavily: allowTavily })
  }

  let ranked = applyRemoteHonesty(
    sortByProximity(
      rankCandidates(collected, workingPoll, age),
      activeLocation,
      preferJunior,
      experienceLevel
    ),
    workingPoll
  )

  const widenInternshipAts = async () => {
    const loc = workingPoll.location || activeLocation.label || 'Singapore'
    const field = (workingPoll.field || 'software engineer').trim() || 'software engineer'
    const lastChance = await Promise.all([
      fetchAtsSeedCandidates(workingPoll, activeLocation, { fetchImpl, health }).then(asCandidates),
      fetchMyCareersFutureCandidates(workingPoll, activeLocation, { fetchImpl, health }).then(asCandidates),
      boardCandidates(locatedPoll, age, {
        query: `${field} intern`,
        location: pollRemote || !locatedPoll.location.trim() ? '' : locatedPoll.location,
        workplace: pollRemote ? 'remote' : locatedPoll.workplace,
      }),
      boardCandidates(locatedPoll, age, {
        query: 'software engineer internship',
        location: pollRemote || !locatedPoll.location.trim() ? '' : locatedPoll.location,
        workplace: pollRemote ? 'remote' : locatedPoll.workplace,
      }),
      ...(allowTavily
        ? [
            webCandidates(
              locatedPoll,
              age,
              `"${field} intern" ${loc} (site:jobs.lever.co OR site:boards.greenhouse.io OR site:mycareersfuture.gov.sg)`.trim()
            ),
          ]
        : []),
    ])
    collected = filterCandidatesWithStats(
      dedupeCandidates([...collected, ...lastChance.flat()]),
      locatedPoll,
      age,
      'internship-widen'
    ).kept
    ranked = applyRemoteHonesty(
      sortByProximity(
        rankCandidates(collected, workingPoll, age),
        activeLocation,
        preferJunior,
        experienceLevel
      ),
      workingPoll
    )
    console.info('[jobs.match] after internship ATS widen', { count: ranked.length })
  }

  if (workingPoll.kind === 'internship') {
    await widenInternshipAts()
  }

  if (!options.skipEnrich && ranked.length > 0) {
    const enrichBudgetMs = 1_500
    const unenriched = ranked
    ranked = await Promise.race([
      enrichTopListings(ranked, {
        fetchImpl: options.fetchImpl,
        timeoutMs: 1_200,
        topN: Math.min(8, ranked.length),
        apply: (candidate, extracted) => applyEnrichment(candidate, extracted, workingPoll),
      }),
      new Promise<typeof ranked>((resolve) => {
        setTimeout(() => resolve(unenriched), enrichBudgetMs)
      }),
    ])
    // Prefer keeping enriched rows; only drop clear closed/stale after enrich.
    // Use the WIDEST accepted tier so city+state mixes are not collapsed back to city-only.
    const enrichScope = widestLocationScope(activeTier)
    ranked = filterCandidatesWithStats(ranked, workingPoll, age, 'after-enrich', {
      scope: enrichScope,
      allowRemote: enrichScope === 'remote' || activeTier.includes('remote'),
      cityAliases: cityAliasesFor(originalPlace),
      search: activeLocation,
      preferJunior,
    }).kept
    if (ranked.length === 0 && collected.length > 0) {
      console.warn('[jobs.match] enrich filter emptied set; restoring pre-enrich ranked')
      ranked = applyRemoteHonesty(
        sortByProximity(
          rankCandidates(collected, workingPoll, age),
          activeLocation,
          preferJunior,
          experienceLevel
        ),
        workingPoll
      ).slice(0, 10)
    } else {
      ranked = applyRemoteHonesty(
        sortByProximity(
          rankCandidates(ranked, workingPoll, age),
          activeLocation,
          preferJunior,
          experienceLevel
        ),
        workingPoll
      )
    }
    // Enrich/filter can drop below the internship floor — widen again and restore.
    if (workingPoll.kind === 'internship' && ranked.length < 6) {
      await widenInternshipAts()
      if (ranked.length < 6 && collected.length > ranked.length) {
        ranked = applyRemoteHonesty(
          sortByProximity(
            rankCandidates(collected, workingPoll, age),
            activeLocation,
            preferJunior,
            experienceLevel
          ),
          workingPoll
        ).slice(0, 12)
      }
    }
  }

  // Pad thin sets from the remaining primary pool (heuristic) up to the card target.
  const cardTarget = locatedPoll.kind === 'internship' ? 8 : MATCH_CANDIDATE_FLOOR
  if (ranked.length < cardTarget) {
    const padPool = sortByProximity(
      rankCandidates(
        primaryPool.filter((candidate) => {
          const key = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
          return key && !ranked.some((row) => (listingIdentityKey(row.url) || normalizeUrl(row.url)) === key)
        }),
        workingPoll,
        age
      ),
      activeLocation,
      preferJunior,
      experienceLevel
    )
    const padScope = widestLocationScope(activeTier)
    const padFiltered = filterCandidatesWithStats(padPool, workingPoll, age, 'heuristic-pad', {
      scope: padScope,
      allowRemote: activeTier.includes('remote'),
      cityAliases: cityAliasesFor(originalPlace),
      search: activeLocation,
      preferJunior,
    }).kept
    for (const candidate of padFiltered) {
      if (ranked.length >= cardTarget) break
      const key = listingIdentityKey(candidate.url) || normalizeUrl(candidate.url)
      if (!key || ranked.some((row) => (listingIdentityKey(row.url) || normalizeUrl(row.url)) === key)) {
        continue
      }
      ranked.push({
        ...candidate,
        locationTier: candidate.locationTier || padScope,
      })
    }
    ranked = applyRemoteHonesty(
      sortByProximity(rankCandidates(ranked, workingPoll, age), activeLocation, preferJunior, experienceLevel),
      workingPoll
    )
  }

  ranked = capGlassdoorCandidates(ranked, 2)
  const tierCounts: Partial<Record<LocationWidenScope, number>> = {}
  for (const candidate of ranked) {
    const tier = candidate.locationTier || activeTier[0] || 'country'
    tierCounts[tier] = (tierCounts[tier] || 0) + 1
  }
  health.log('[jobs.match] source-health-final')
  console.info('[jobs.match] final', {
    count: ranked.length,
    verifiedRemote: ranked.filter((c) => c.verifiedRemote).length,
    glassdoor: ranked.filter((c) => isGlassdoorUrl(c.url)).length,
    location: activeLocation.label,
    widened: activeLocation.widenNote || null,
    tierCounts,
    kindNote,
  })
  return {
    candidates: ranked,
    location: activeLocation,
    sourceHealth: health.summary(),
    tierCounts,
    kindNote,
  }
}