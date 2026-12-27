/**
 * Keyless remote / India-friendly job feeds (Himalayas, Arbeitnow).
 */

import type { ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import type { SourceHealthLog } from './source-health'
import type { AtsJobCandidate } from './ats-boards'
import { atsTitleMatchesQuery, atsInternshipOk } from './ats-boards'
import { cachedJobSource } from './source-cache'

function indiaFriendlyRemoteLocation(location: string, search: ResolvedLocation): boolean {
  const place = location.toLowerCase()
  if (!place || place === 'remote' || place === 'worldwide' || place === 'anywhere' || place === 'global') {
    return true
  }
  if (search.countryCode === 'IN') {
    return /\bindia\b|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|karnataka|maharashtra|tamil/i.test(
      place
    )
  }
  if (search.countryCode === 'SG') {
    return /\bsingapore\b|\bsg\b|asia|apac/i.test(place)
  }
  if (search.countryCode === 'GB') {
    return /\b(?:uk|united kingdom|london|england|scotland|wales|europe|emea|worldwide|anywhere|global)\b/i.test(
      place
    )
  }
  if (search.countryCode === 'US') {
    return /\b(?:us|usa|united states|america|worldwide|anywhere|global)\b/i.test(place)
  }
  return true
}

/** Himalayas remote job search API (keyless). */
export async function fetchHimalayasCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const runner = async () => {
    const url = new URL('https://himalayas.app/jobs/api/search')
    const field = poll.field || 'software engineer'
    const query =
      poll.kind === 'internship'
        ? `${field} intern OR internship OR graduate OR fresher OR "early career"`
        : field
    url.searchParams.set('q', query)
    url.searchParams.set('limit', poll.kind === 'internship' ? '30' : '20')
    if (search.countryCode === 'IN') url.searchParams.set('country', 'India')
    if (search.countryCode === 'SG') url.searchParams.set('country', 'Singapore')
    if (search.countryCode === 'GB') url.searchParams.set('country', 'United Kingdom')
    if (search.countryCode === 'US') url.searchParams.set('country', 'United States')
    const payload = (await cachedJobSource(`himalayas:${url.searchParams.toString()}`, 15 * 60_000, async () => {
      const response = await fetchImpl(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
        signal: AbortSignal.timeout(6_000),
      })
      if (!response.ok) throw new Error(`himalayas ${response.status}`)
      return response.json()
    })) as {
      jobs?: Array<{
        title?: string
        companyName?: string
        applicationLink?: string
        guid?: string
        excerpt?: string
        description?: string
        locationRestrictions?: string[]
        pubDate?: string
        employmentType?: string
      }>
    }
    const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
    const out: AtsJobCandidate[] = []
    for (const job of jobs) {
      const title = String(job.title || '').trim()
      const absolute = String(job.applicationLink || job.guid || '').trim()
      if (!title || !absolute) continue
      if (!atsInternshipOk(title, poll.kind)) continue
      if (!atsTitleMatchesQuery(title, poll)) continue
      const restrictions = Array.isArray(job.locationRestrictions) ? job.locationRestrictions : []
      const location =
        restrictions.length === 0
          ? search.countryCode === 'IN'
            ? 'Remote · India'
            : search.countryCode === 'GB'
              ? 'Remote · United Kingdom'
              : 'Remote'
          : restrictions.length > 4 && search.country
            ? `Remote · ${search.country}`
            : restrictions.join(', ')
      if (restrictions.length > 0 && !indiaFriendlyRemoteLocation(restrictions.join(' '), search)) {
        continue
      }
      out.push({
        title,
        company: String(job.companyName || 'Company').trim(),
        location,
        description: String(job.excerpt || job.description || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 600),
        url: absolute,
        jobType: job.employmentType || (poll.kind === 'internship' ? 'internship' : null),
        source: 'himalayas',
        datePosted: typeof job.pubDate === 'string' ? job.pubDate : undefined,
        verifiedRemote: true,
      })
      if (out.length >= 14) break
    }
    return out
  }
  if (options.health) return options.health.track('himalayas', 'primary', runner)
  try {
    return await runner()
  } catch {
    return []
  }
}

/** Arbeitnow public job board API (keyless; EU-heavy, keep India/remote when relevant). */
export async function fetchArbeitnowCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const runner = async () => {
    const url = new URL('https://www.arbeitnow.com/api/job-board-api')
    url.searchParams.set('search', poll.field || 'software engineer')
    url.searchParams.set('page', '1')
    const payload = (await cachedJobSource(`arbeitnow:${url.searchParams.toString()}`, 15 * 60_000, async () => {
      const response = await fetchImpl(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
        signal: AbortSignal.timeout(6_000),
      })
      if (!response.ok) throw new Error(`arbeitnow ${response.status}`)
      return response.json()
    })) as {
      data?: Array<{
        slug?: string
        url?: string
        title?: string
        company_name?: string
        description?: string
        location?: string
        remote?: boolean
        created_at?: string
        job_types?: string[]
      }>
    }
    const jobs = Array.isArray(payload.data) ? payload.data : []
    const out: AtsJobCandidate[] = []
    for (const job of jobs) {
      const title = String(job.title || '').trim()
      const absolute = String(job.url || '').trim()
      if (!title || !absolute) continue
      if (!atsInternshipOk(title, poll.kind)) continue
      if (!atsTitleMatchesQuery(title, poll)) continue
      const location = String(job.location || (job.remote ? 'Remote' : '')).trim() || 'Remote'
      if (search.countryCode === 'IN' || search.countryCode === 'SG' || search.countryCode === 'GB') {
        if (!indiaFriendlyRemoteLocation(location, search) && !job.remote) continue
      }
      if (search.countryCode === 'GB' && !job.remote) {
        if (!/\b(?:london|united kingdom|\buk\b|england|manchester|birmingham|edinburgh|glasgow)\b/i.test(location)) {
          continue
        }
      }
      out.push({
        title,
        company: String(job.company_name || 'Company').trim(),
        location,
        description: String(job.description || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 600),
        url: absolute,
        jobType: poll.kind === 'internship' ? 'internship' : job.job_types?.[0] || null,
        source: 'arbeitnow',
        datePosted: typeof job.created_at === 'string' ? job.created_at : undefined,
        verifiedRemote: Boolean(job.remote) || /\bremote\b/i.test(location),
      })
      if (out.length >= 10) break
    }
    return out
  }
  if (options.health) return options.health.track('arbeitnow', 'primary', runner)
  try {
    return await runner()
  } catch {
    return []
  }
}
