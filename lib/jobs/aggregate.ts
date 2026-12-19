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

export async function gatherJobCandidates(
  poll: JobPoll,
  options: GatherJobCandidatesOptions = {}
): Promise<JobCandidate[]> {
  const age = options.age ?? null
  const query = pollToSearchQuery(poll)
  const experience = preferredExperience(poll, age)
  const collected: JobCandidate[] = []

  const board = await searchLiveJobs({
    query,
    location: poll.location,
    workplace: poll.workplace,
    jobType: poll.kind === 'internship' ? 'internship' : 'any',
    experience,
    salaryMin: null,
    salaryMax: null,
    postedWithin: 'any',
    page: 1,
  }).catch(() => null)

  if (board?.jobs) {
    collected.push(
      ...board.jobs.map(listingToCandidate).filter((candidate) => keepCandidate(candidate, poll, age))
    )
  }

  const webQuery = `${query} ${poll.location || ''} ${poll.kind} apply`.trim()
  try {
    const web = await searchTavily(webQuery, 8)
    collected.push(
      ...web
        .filter((item) => item.url)
        .map((item) => webToCandidate(item, poll))
        .filter((candidate) => keepCandidate(candidate, poll, age))
    )
  } catch {
    try {
      const web = await searchDuckDuckGo(webQuery, 8)
      collected.push(
        ...web
          .filter((item) => item.url)
          .map((item) => webToCandidate(item, poll))
          .filter((candidate) => keepCandidate(candidate, poll, age))
      )
    } catch {
      // Boards may still have returned listings.
    }
  }

  const seen = new Set<string>()
  return collected.filter((candidate) => {
    const key = normalizeUrl(candidate.url)
    if (!candidate.url || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
