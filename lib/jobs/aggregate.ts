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
import { seeListingLabel } from './match-copy'

export interface JobCandidate {
  title: string
  company: string
  location: string
  description: string
  url: string
  jobType: string | null
  source: string
}

export interface GatherJobCandidatesOptions {
  age?: number | null
}

/** Soft floor: widen sources when filtering leaves fewer than this. */
export const MATCH_CANDIDATE_FLOOR = 4

function listingToCandidate(job: JobListing): JobCandidate {
  return {
    title: cleanListingText(job.title),
    company: cleanListingText(job.company),
    location: cleanListingText(job.location),
    description: cleanListingText(job.description).slice(0, 500),
    url: job.url,
    jobType: job.jobType,
    source: job.source,
  }
}

function webToCandidate(
  item: { title: string; url: string; content: string },
  poll: JobPoll
): JobCandidate {
  const seeListing = seeListingLabel(poll.language)
  return {
    title: cleanListingText(item.title),
    company: seeListing,
    location: poll.location ? cleanListingText(poll.location) : seeListing,
    description: cleanListingText(item.content).slice(0, 500),
    url: item.url,
    jobType: poll.kind,
    source: 'web',
  }
}

function keepCandidate(candidate: JobCandidate, poll: JobPoll, age: number | null | undefined): boolean {
  if (!looksLikeJobListing(candidate)) return false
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
  return board.jobs.map(listingToCandidate).filter((candidate) => keepCandidate(candidate, poll, age))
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

  return collected
}
