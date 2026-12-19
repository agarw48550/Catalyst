import { searchTavily } from '@/lib/search/tavily'
import { searchDuckDuckGo } from '@/lib/search/duckduckgo'
import { searchLiveJobs } from './search'
import { pollToSearchQuery, type JobPoll } from './poll'
import { normalizeUrl } from './match-schema'
import {
  cleanListingText,
  looksLikeJobListing,
  shouldDropForYouthOrInternship,
  type ExperienceLevel,
  type JobListing,
  type Workplace,
} from './filters'
import {
  extractListingContent,
  isAggregatorLanding,
  isClosedOrStaleListing,
  listingSourceScore,
  looksLikeAuthWall,
  resolveCandidateLocation,
  wantsRemoteSearch,
  type ExtractedListing,
} from './listing-extract'
import { enrichTopListings } from './page-enrich'
import { seeListingLabel } from './match-copy'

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
}

export interface GatherJobCandidatesOptions {
  age?: number | null
  /** Skip live page enrichment (tests). */
  skipEnrich?: boolean
  fetchImpl?: typeof fetch
}

/** Soft floor: widen sources when filtering leaves fewer than this. */
export const MATCH_CANDIDATE_FLOOR = 4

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
  const resolved = resolveCandidateLocation({
    location: extracted.location || base.location || '',
    description,
    pollWantsRemote: pollRemote,
  })
  const company = cleanListingText(extracted.company || base.company)
  const seeListing = seeListingLabel(poll.language)

  return {
    title: cleanListingText(extracted.title || base.title),
    company: company || seeListing,
    location: resolved.location,
    description,
    url: base.url,
    jobType: base.jobType,
    source: base.source,
    verifiedRemote: resolved.verifiedRemote,
    datePosted: extracted.datePosted || base.datePosted,
    validThrough: extracted.validThrough || base.validThrough,
  }
}

function listingToCandidate(job: JobListing, poll: JobPoll): JobCandidate {
  const extracted = extractListingContent(job.description || '', {
    snippet: job.description || '',
    title: job.title,
  })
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
  const extracted = extractListingContent('', {
    snippet: item.content || '',
    title: item.title,
  })
  return buildCandidateFromExtract(
    {
      title: item.title,
      company: '',
      location: '',
      url: item.url,
      jobType: poll.kind,
      source: 'web',
    },
    extracted,
    poll,
    item.content || ''
  )
}

function applyEnrichment(candidate: JobCandidate, extracted: ExtractedListing, poll: JobPoll): JobCandidate {
  // Prefer structured location from the page; keep prior known place when enrich finds none.
  const priorLocation = candidate.location.startsWith('Not remote:')
    ? candidate.location.replace(/^Not remote:\s*/i, '')
    : candidate.location
  const merged: ExtractedListing = {
    ...extracted,
    location: extracted.location || priorLocation || undefined,
    company: extracted.company || (candidate.company !== seeListingLabel('en') ? candidate.company : undefined),
    title: extracted.title || candidate.title,
  }
  return buildCandidateFromExtract(
    {
      title: candidate.title,
      company: candidate.company,
      location: priorLocation,
      url: candidate.url,
      jobType: candidate.jobType,
      source: candidate.source,
      datePosted: candidate.datePosted,
      validThrough: candidate.validThrough,
    },
    merged,
    poll,
    candidate.description
  )
}

function keepCandidate(candidate: JobCandidate, poll: JobPoll, age: number | null | undefined): boolean {
  if (!looksLikeJobListing(candidate)) return false
  if (isAggregatorLanding(candidate.url, candidate.title)) return false
  if (looksLikeAuthWall(candidate.description)) return false
  if (
    isClosedOrStaleListing({
      title: candidate.title,
      description: candidate.description,
      datePosted: candidate.datePosted,
      validThrough: candidate.validThrough,
    })
  ) {
    return false
  }
  if (
    shouldDropForYouthOrInternship(candidate, {
      age,
      kind: poll.kind,
      experience: poll.experience,
    })
  ) {
    return false
  }
  return true
}

function preferredExperience(poll: JobPoll, age: number | null | undefined): ExperienceLevel {
  if (poll.kind === 'internship' || (age != null && age < 18)) return 'entry'
  return poll.experience
}

function dedupeCandidates(candidates: JobCandidate[]): JobCandidate[] {
  const seen = new Set<string>()
  return candidates.filter((candidate) => {
    const key = normalizeUrl(candidate.url)
    if (!candidate.url || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function rankCandidates(candidates: JobCandidate[], poll: JobPoll): JobCandidate[] {
  const pollRemote = wantsRemoteSearch(poll)
  return [...candidates].sort((a, b) => {
    if (pollRemote) {
      const remoteDelta = Number(Boolean(b.verifiedRemote)) - Number(Boolean(a.verifiedRemote))
      if (remoteDelta !== 0) return remoteDelta
    }
    return (
      listingSourceScore({ url: b.url, title: b.title, source: b.source }) -
      listingSourceScore({ url: a.url, title: a.title, source: a.source })
    )
  })
}

function applyRemoteHonesty(candidates: JobCandidate[], poll: JobPoll): JobCandidate[] {
  if (!wantsRemoteSearch(poll)) return candidates
  const remote = candidates.filter((candidate) => candidate.verifiedRemote)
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
  const base = field.replace(/\s+/g, ' ')
  const related =
    poll.kind === 'internship'
      ? [`${base} internship`, `junior ${base}`, `${base} trainee`]
      : [`junior ${base}`, `${base} intern`, `entry level ${base}`]
  const primary = pollToSearchQuery(poll).toLowerCase()
  return related.filter((query) => query.toLowerCase() !== primary)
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
  const board = await searchLiveJobs(
    {
      query: overrides.query ?? pollToSearchQuery(poll),
      location: overrides.location ?? poll.location,
      workplace: overrides.workplace ?? poll.workplace,
      jobType: poll.kind === 'internship' ? 'internship' : 'any',
      experience,
      salaryMin: null,
      salaryMax: null,
      postedWithin: 'any',
      page: 1,
    },
    {
      unpaged: true,
      extraAdzunaPages: overrides.extraAdzunaPages ?? 0,
      limit: 50,
    }
  ).catch(() => null)

  if (!board?.jobs) return []
  return board.jobs.map((job) => listingToCandidate(job, poll)).filter((candidate) => keepCandidate(candidate, poll, age))
}

async function webCandidates(poll: JobPoll, age: number | null | undefined, query: string): Promise<JobCandidate[]> {
  const webQuery = `${query} ${poll.location || ''} ${poll.kind} apply`.trim()
  try {
    const web = await searchTavily(webQuery, 8)
    return web
      .filter((item) => item.url)
      .map((item) => webToCandidate(item, poll))
      .filter((candidate) => keepCandidate(candidate, poll, age))
  } catch {
    try {
      const web = await searchDuckDuckGo(webQuery, 8)
      return web
        .filter((item) => item.url)
        .map((item) => webToCandidate(item, poll))
        .filter((candidate) => keepCandidate(candidate, poll, age))
    } catch {
      return []
    }
  }
}

/** Helpful next searches when match still returns nothing. */
export function emptyMatchSuggestions(poll: JobPoll): string[] {
  const field = poll.field.trim() || 'data analyst'
  const suggestions = ['Broaden the location, or try Remote']
  if (poll.kind === 'internship') {
    suggestions.push(`junior ${field}`, `${field} intern`)
  } else {
    suggestions.push(`junior ${field}`, `${field} intern`)
  }
  return suggestions
}

export async function gatherJobCandidates(
  poll: JobPoll,
  options: GatherJobCandidatesOptions = {}
): Promise<JobCandidate[]> {
  const age = options.age ?? null
  const query = pollToSearchQuery(poll)
  let collected = dedupeCandidates([
    ...(await boardCandidates(poll, age)),
    ...(await webCandidates(poll, age, query)),
  ])

  if (collected.length < MATCH_CANDIDATE_FLOOR) {
    collected = dedupeCandidates([
      ...collected,
      ...(await boardCandidates(poll, age, { extraAdzunaPages: 1 })),
    ])
  }

  const locationTrimmed = poll.location.trim()
  const needsRemoteWiden =
    collected.length < MATCH_CANDIDATE_FLOOR &&
    (Boolean(locationTrimmed) || poll.workplace === 'onsite' || poll.workplace === 'hybrid')

  if (needsRemoteWiden) {
    collected = dedupeCandidates([
      ...collected,
      ...(await boardCandidates(poll, age, {
        location: '',
        workplace: 'remote',
        extraAdzunaPages: 1,
      })),
      ...(await webCandidates(
        { ...poll, location: '', workplace: 'remote' },
        age,
        query
      )),
    ])
  }

  if (collected.length < MATCH_CANDIDATE_FLOOR) {
    for (const related of relatedSearchQueries(poll)) {
      collected = dedupeCandidates([
        ...collected,
        ...(await boardCandidates(poll, age, {
          query: related,
          location: needsRemoteWiden || !locationTrimmed ? '' : poll.location,
          workplace: needsRemoteWiden ? 'remote' : poll.workplace,
        })),
      ])
      if (collected.length >= MATCH_CANDIDATE_FLOOR) break
    }
  }

  let ranked = applyRemoteHonesty(rankCandidates(collected, poll), poll)

  if (!options.skipEnrich && ranked.length > 0) {
    ranked = await enrichTopListings(ranked, {
      fetchImpl: options.fetchImpl,
      apply: (candidate, extracted) => applyEnrichment(candidate, extracted, poll),
    })
    ranked = ranked.filter((candidate) => keepCandidate(candidate, poll, age))
    ranked = applyRemoteHonesty(rankCandidates(ranked, poll), poll)
  }

  return ranked
}
