import { searchTavily } from '@/lib/search/tavily'
import { searchDuckDuckGo } from '@/lib/search/duckduckgo'
import { searchLiveJobs } from './search'
import { pollToSearchQuery, type JobPoll } from './poll'
import { normalizeUrl } from './match-schema'
import type { JobListing } from './filters'

export interface JobCandidate {
  title: string
  company: string
  location: string
  description: string
  url: string
  jobType: string | null
  source: string
}

function listingToCandidate(job: JobListing): JobCandidate {
  return {
    title: job.title,
    company: job.company,
    location: job.location,
    description: job.description.slice(0, 500),
    url: job.url,
    jobType: job.jobType,
    source: job.source,
  }
}

export async function gatherJobCandidates(poll: JobPoll): Promise<JobCandidate[]> {
  const query = pollToSearchQuery(poll)
  const collected: JobCandidate[] = []

  const board = await searchLiveJobs({
    query,
    location: poll.location,
    workplace: poll.workplace,
    jobType: poll.kind === 'internship' ? 'internship' : 'any',
    experience: poll.experience,
    salaryMin: null,
    salaryMax: null,
    postedWithin: 'any',
    page: 1,
  }).catch(() => null)

  if (board?.jobs) collected.push(...board.jobs.map(listingToCandidate))

  const webQuery = `${query} ${poll.location || ''} ${poll.kind} apply`.trim()
  try {
    const web = await searchTavily(webQuery, 8)
    collected.push(
      ...web
        .filter((item) => item.url)
        .map((item) => ({
          title: item.title,
          company: 'See listing',
          location: poll.location || 'See listing',
          description: item.content.slice(0, 500),
          url: item.url,
          jobType: poll.kind,
          source: 'web',
        })),
    )
  } catch {
    try {
      const web = await searchDuckDuckGo(webQuery, 8)
      collected.push(
        ...web
          .filter((item) => item.url)
          .map((item) => ({
            title: item.title,
            company: 'See listing',
            location: poll.location || 'See listing',
            description: item.content.slice(0, 500),
            url: item.url,
            jobType: poll.kind,
            source: 'web',
          })),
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
