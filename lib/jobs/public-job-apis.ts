/**
 * Extra public-apis job boards, fetched only when the source router selects them.
 * Keyed boards return [] when the matching env var is missing.
 */

import { atsInternshipOk, type AtsJobCandidate } from './ats-boards'
import { stripHtml } from './filters'
import { titleMatchesPollField } from './listing-extract'
import type { ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import { cachedJobSource } from './source-cache'
import {
  jobSourceEnvFromProcess,
  selectJobSources,
  type JobSourceEnv,
  type RoutedJobSource,
} from './source-router'
import type { SourceHealthLog } from './source-health'

const USER_AGENT = 'CatalystJobResearch/1.0'
const DEFAULT_TIMEOUT_MS = 4_500

export interface PublicApiFetchOptions {
  fetchImpl?: typeof fetch
  health?: SourceHealthLog
  env?: Partial<JobSourceEnv>
  timeoutMs?: number
  now?: number
  clientIp?: string
  userAgent?: string
}

function clip(text: string, max = 600): string {
  return stripHtml(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function basicAuth(username: string, password = ''): string {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  return fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: 'application/json, application/xml, text/xml;q=0.9, */*;q=0.8',
      'User-Agent': USER_AGENT,
      ...(init?.headers || {}),
    },
  })
}

function keepListing(
  title: string,
  url: string,
  poll: JobPoll
): boolean {
  if (!title || !url) return false
  if (!atsInternshipOk(title, poll.kind)) return false
  if (!titleMatchesPollField(title, poll.field)) return false
  return true
}

function xmlTag(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(
    new RegExp(`<${escaped}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${escaped}>`, 'i')
  )
  return (match?.[1] || '').trim()
}

export async function fetchRemoteOkCandidates(
  poll: JobPoll,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const tag = classifyRemoteOkTag(poll.field)
  const cacheKey = `remoteok:${tag}`
  const payload = await cachedJobSource(cacheKey, 30 * 60_000, async () => {
    const url = tag ? `https://remoteok.com/api?tag=${encodeURIComponent(tag)}` : 'https://remoteok.com/api'
    const response = await fetchWithTimeout(fetchImpl, url, undefined, timeoutMs)
    if (!response.ok) throw new Error(`remoteok ${response.status}`)
    return (await response.json()) as unknown
  }, options.now)
  const rows = Array.isArray(payload) ? payload : []
  const out: AtsJobCandidate[] = []
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    const job = raw as Record<string, unknown>
    if (job.legal || job.last_updated) continue
    const title = String(job.position || job.title || '').trim()
    const url = String(job.url || job.apply_url || '').trim()
    if (!keepListing(title, url, poll)) continue
    const location = String(job.location || 'Remote').trim() || 'Remote'
    out.push({
      title,
      company: String(job.company || 'Company').trim(),
      location,
      description: clip(String(job.description || '')),
      url,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'remoteok',
      datePosted: typeof job.date === 'string' ? job.date : undefined,
      verifiedRemote: true,
    })
    if (out.length >= 12) break
  }
  return out
}

function classifyRemoteOkTag(field: string): string {
  const value = field.toLowerCase()
  if (/market/.test(value)) return 'marketing'
  if (/design/.test(value)) return 'design'
  if (/data|machine|ml|ai/.test(value)) return 'data'
  if (/software|develop|engineer|python|react/.test(value)) return 'dev'
  return ''
}

export async function fetchDevitjobsCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  if (search.countryCode !== 'GB') return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 8_000
  const xml = await cachedJobSource(
    'devitjobs:uk-feed',
    30 * 60_000,
    async () => {
      const response = await fetchWithTimeout(
        fetchImpl,
        'https://devitjobs.uk/job_feed.xml',
        { headers: { Accept: 'application/xml, text/xml' } },
        timeoutMs
      )
      if (!response.ok) throw new Error(`devitjobs ${response.status}`)
      return response.text()
    },
    options.now
  )
  const blocks = xml.split(/<job[\s>]/i).slice(1)
  const city = (search.city || search.label || '').toLowerCase()
  const out: AtsJobCandidate[] = []
  for (const block of blocks) {
    const title = xmlTag(block, 'title') || xmlTag(block, 'name')
    const url = xmlTag(block, 'url') || xmlTag(block, 'link')
    if (!keepListing(title, url, poll)) continue
    const location = [xmlTag(block, 'city'), xmlTag(block, 'region'), xmlTag(block, 'country')]
      .filter(Boolean)
      .join(', ')
    if (city && city !== 'united kingdom' && city !== 'uk' && city !== 'london') {
      if (location && !location.toLowerCase().includes(city) && !/\bremote\b/i.test(location)) {
        continue
      }
    } else if (city === 'london' && location && !/london|remote/i.test(location)) {
      continue
    }
    out.push({
      title,
      company: xmlTag(block, 'company') || xmlTag(block, 'company-name') || 'Company',
      location: location || 'United Kingdom',
      description: clip(xmlTag(block, 'description')),
      url,
      jobType: xmlTag(block, 'job-type') || xmlTag(block, 'jobtype') || null,
      source: 'devitjobs',
      datePosted: xmlTag(block, 'pubdate') || undefined,
      verifiedRemote: /\bremote\b/i.test(`${title} ${location}`),
    })
    if (out.length >= 14) break
  }
  return out
}

export async function fetchAiJobsCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://artificialintelligencejobs.co/api/jobs')
  url.searchParams.set('q', poll.field || 'software')
  url.searchParams.set('limit', '30')
  if (search.city) url.searchParams.set('city', search.city)
  if (poll.workplace === 'remote') url.searchParams.set('remote', 'true')
  const cacheKey = `aijobs:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    15 * 60_000,
    async () => {
      const response = await fetchWithTimeout(fetchImpl, url.toString(), undefined, timeoutMs)
      if (!response.ok) throw new Error(`aijobs ${response.status}`)
      return response.json()
    },
    options.now
  )) as { jobs?: Array<Record<string, unknown>> }
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const href = String(job.url || job.apply_url || '').trim()
    if (!keepListing(title, href, poll)) continue
    const location = String(job.location || (job.remote ? 'Remote' : search.label)).trim()
    if (search.city && location && !job.remote) {
      const city = search.city.toLowerCase()
      const hay = location.toLowerCase()
      if (!hay.includes(city) && search.country && !hay.includes(search.country.toLowerCase())) {
        continue
      }
    }
    out.push({
      title,
      company: String(job.company || 'Company').trim(),
      location,
      description: clip(`${title} at ${job.company || 'Company'} · ${location}`),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : String(job.level || '') || null,
      source: 'aijobs',
      datePosted: typeof job.posted === 'string' ? job.posted : undefined,
      verifiedRemote: job.remote === true || /\bremote\b/i.test(location),
    })
    if (out.length >= 12) break
  }
  return out
}

export async function fetchAiDevJobsCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://aidevboard.com/api/v1/jobs')
  url.searchParams.set('q', poll.field || 'machine learning')
  url.searchParams.set('per_page', '20')
  if (search.label) url.searchParams.set('location', search.city || search.label)
  if (poll.workplace === 'remote') url.searchParams.set('workplace', 'remote')
  const cacheKey = `aidevjobs:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    15 * 60_000,
    async () => {
      const response = await fetchWithTimeout(fetchImpl, url.toString(), undefined, timeoutMs)
      if (!response.ok) throw new Error(`aidevjobs ${response.status}`)
      return response.json()
    },
    options.now
  )) as { jobs?: Array<Record<string, unknown>> }
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const slug = String(job.slug || job.id || '').trim()
    const href =
      String(job.url || job.apply_url || '').trim() ||
      (slug ? `https://aidevboard.com/jobs/${slug}` : '')
    if (!keepListing(title, href, poll)) continue
    const location = String(job.location || search.label || 'Remote').trim()
    out.push({
      title,
      company: String(job.company_name || job.company || 'Company').trim(),
      location,
      description: clip(String(job.description || '')),
      url: href,
      jobType: typeof job.type === 'string' ? job.type : null,
      source: 'aidevjobs',
      datePosted: typeof job.posted_at === 'string' ? job.posted_at : undefined,
      verifiedRemote: /\bremote\b/i.test(`${location} ${job.workplace || ''}`),
    })
    if (out.length >= 10) break
  }
  return out
}

export async function fetchReedCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const env = { ...jobSourceEnvFromProcess(), ...(options.env || {}) }
  if (!env.reedApiKey || search.countryCode !== 'GB') return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://www.reed.co.uk/api/1.0/search')
  url.searchParams.set('keywords', poll.kind === 'internship' ? `${poll.field} intern` : poll.field)
  url.searchParams.set('locationName', search.city || search.label || 'London')
  url.searchParams.set('resultsToTake', '20')
  const cacheKey = `reed:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    10 * 60_000,
    async () => {
      const response = await fetchWithTimeout(
        fetchImpl,
        url.toString(),
        { headers: { Authorization: basicAuth(env.reedApiKey) } },
        timeoutMs
      )
      if (!response.ok) throw new Error(`reed ${response.status}`)
      return response.json()
    },
    options.now
  )) as { results?: Array<Record<string, unknown>> }
  const jobs = Array.isArray(payload.results) ? payload.results : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.jobTitle || '').trim()
    const href = String(job.jobUrl || '').trim()
    if (!keepListing(title, href, poll)) continue
    out.push({
      title,
      company: String(job.employerName || 'Company').trim(),
      location: String(job.locationName || search.label).trim(),
      description: clip(String(job.jobDescription || '')),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'reed',
      datePosted: typeof job.date === 'string' ? job.date : undefined,
    })
    if (out.length >= 14) break
  }
  return out
}

export async function fetchFindworkCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const env = { ...jobSourceEnvFromProcess(), ...(options.env || {}) }
  if (!env.findworkApiKey) return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://findwork.dev/api/jobs/')
  url.searchParams.set('search', poll.field)
  if (poll.workplace === 'remote') url.searchParams.set('location', 'remote')
  else if (search.label) url.searchParams.set('location', search.city || search.label)
  const cacheKey = `findwork:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    10 * 60_000,
    async () => {
      const response = await fetchWithTimeout(
        fetchImpl,
        url.toString(),
        { headers: { Authorization: `Token ${env.findworkApiKey}` } },
        timeoutMs
      )
      if (!response.ok) throw new Error(`findwork ${response.status}`)
      return response.json()
    },
    options.now
  )) as { results?: Array<Record<string, unknown>> }
  const jobs = Array.isArray(payload.results) ? payload.results : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.role || job.title || '').trim()
    const href = String(job.url || '').trim()
    if (!keepListing(title, href, poll)) continue
    const location = String(job.location || search.label).trim()
    out.push({
      title,
      company: String(job.company_name || 'Company').trim(),
      location,
      description: clip(String(job.text || job.description || '')),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'findwork',
      datePosted: typeof job.date_posted === 'string' ? job.date_posted : undefined,
      verifiedRemote: /\bremote\b/i.test(location),
    })
    if (out.length >= 12) break
  }
  return out
}

export async function fetchUsaJobsCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const env = { ...jobSourceEnvFromProcess(), ...(options.env || {}) }
  if (!env.usajobsApiKey || !env.usajobsUserAgent || search.countryCode !== 'US') return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://data.usajobs.gov/api/Search')
  url.searchParams.set('Keyword', poll.field)
  if (search.city || search.label) url.searchParams.set('LocationName', search.city || search.label)
  url.searchParams.set('ResultsPerPage', '20')
  const cacheKey = `usajobs:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    10 * 60_000,
    async () => {
      const response = await fetchWithTimeout(
        fetchImpl,
        url.toString(),
        {
          headers: {
            Host: 'data.usajobs.gov',
            'User-Agent': env.usajobsUserAgent,
            'Authorization-Key': env.usajobsApiKey,
          },
        },
        timeoutMs
      )
      if (!response.ok) throw new Error(`usajobs ${response.status}`)
      return response.json()
    },
    options.now
  )) as {
    SearchResult?: {
      SearchResultItems?: Array<{ MatchedObjectDescriptor?: Record<string, unknown> }>
    }
  }
  const items = payload.SearchResult?.SearchResultItems || []
  const out: AtsJobCandidate[] = []
  for (const item of items) {
    const job = item.MatchedObjectDescriptor || {}
    const title = String(job.PositionTitle || '').trim()
    const href = String(job.PositionURI || job.ApplyURI || '').trim()
    if (!title || !href) continue
    if (!atsInternshipOk(title, poll.kind) && poll.kind === 'internship') continue
    const locations = Array.isArray(job.PositionLocation)
      ? (job.PositionLocation as Array<{ LocationName?: string }>)
          .map((row) => row.LocationName)
          .filter(Boolean)
          .join(', ')
      : search.label
    out.push({
      title,
      company: String(job.OrganizationName || 'US Government').trim(),
      location: locations || 'United States',
      description: clip(String(job.QualificationSummary || job.UserArea || '')),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'usajobs',
    })
    if (out.length >= 12) break
  }
  return out
}

function careerjetLocale(country: ResolvedLocation['countryCode']): string {
  if (country === 'SG') return 'en_SG'
  if (country === 'GB') return 'en_GB'
  if (country === 'IN') return 'en_IN'
  if (country === 'US') return 'en_US'
  if (country === 'AU') return 'en_AU'
  if (country === 'CA') return 'en_CA'
  return 'en_GB'
}

export async function fetchCareerjetCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const env = { ...jobSourceEnvFromProcess(), ...(options.env || {}) }
  if (!env.careerjetApiKey) return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://search.api.careerjet.net/v4/query')
  url.searchParams.set('locale_code', careerjetLocale(search.countryCode))
  url.searchParams.set('keywords', poll.field)
  if (search.label) url.searchParams.set('location', search.city || search.label)
  url.searchParams.set('page_size', '20')
  url.searchParams.set('user_ip', options.clientIp || '127.0.0.1')
  url.searchParams.set('user_agent', options.userAgent || USER_AGENT)
  if (poll.kind === 'internship') url.searchParams.set('contract_type', 'i')
  const cacheKey = `careerjet:${url.searchParams.toString()}`
  const payload = (await cachedJobSource(
    cacheKey,
    10 * 60_000,
    async () => {
      const response = await fetchWithTimeout(
        fetchImpl,
        url.toString(),
        {
          headers: {
            Authorization: basicAuth(env.careerjetApiKey),
            Referer: 'https://catalyst-sooty.vercel.app/jobs',
          },
        },
        timeoutMs
      )
      if (!response.ok) throw new Error(`careerjet ${response.status}`)
      return response.json()
    },
    options.now
  )) as { jobs?: Array<Record<string, unknown>>; type?: string }
  if (payload.type && payload.type !== 'JOBS') return []
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const href = String(job.url || '').trim()
    if (!keepListing(title, href, poll)) continue
    out.push({
      title,
      company: String(job.company || 'Company').trim(),
      location: String(job.locations || search.label).trim(),
      description: clip(String(job.description || '')),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'careerjet',
      datePosted: typeof job.date === 'string' ? job.date : undefined,
    })
    if (out.length >= 12) break
  }
  return out
}

export async function fetchJobs2CareersCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const env = { ...jobSourceEnvFromProcess(), ...(options.env || {}) }
  if (!env.jobs2careersId || !env.jobs2careersPass || search.countryCode !== 'US') return []
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const url = new URL('https://api.jobs2careers.com/api/search.php')
  url.searchParams.set('id', env.jobs2careersId)
  url.searchParams.set('pass', env.jobs2careersPass)
  url.searchParams.set('ip', options.clientIp || '127.0.0.1')
  url.searchParams.set('q', poll.field)
  url.searchParams.set('l', search.city || search.label || 'United States')
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '20')
  url.searchParams.set('link', '1')
  const cacheKey = `jobs2careers:${poll.field}:${search.label}`
  const payload = (await cachedJobSource(
    cacheKey,
    10 * 60_000,
    async () => {
      const response = await fetchWithTimeout(fetchImpl, url.toString(), undefined, timeoutMs)
      if (!response.ok) throw new Error(`jobs2careers ${response.status}`)
      return response.json()
    },
    options.now
  )) as { jobs?: Array<Record<string, unknown>> }
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  const out: AtsJobCandidate[] = []
  for (const job of jobs) {
    const title = String(job.title || '').trim()
    const href = String(job.url || '').trim()
    if (!keepListing(title, href, poll)) continue
    const city = Array.isArray(job.city) ? String(job.city[0] || '') : String(job.city || '')
    out.push({
      title,
      company: String(job.company || 'Company').trim(),
      location: city || search.label,
      description: clip(String(job.description || '')),
      url: href,
      jobType: poll.kind === 'internship' ? 'internship' : null,
      source: 'jobs2careers',
    })
    if (out.length >= 12) break
  }
  return out
}

const NEW_SOURCE_FETCHERS: Partial<
  Record<
    RoutedJobSource,
    (poll: JobPoll, search: ResolvedLocation, options: PublicApiFetchOptions) => Promise<AtsJobCandidate[]>
  >
> = {
  remoteok: (poll, _search, options) => fetchRemoteOkCandidates(poll, options),
  devitjobs: fetchDevitjobsCandidates,
  aijobs: fetchAiJobsCandidates,
  aidevjobs: fetchAiDevJobsCandidates,
  reed: fetchReedCandidates,
  findwork: fetchFindworkCandidates,
  usajobs: fetchUsaJobsCandidates,
  careerjet: fetchCareerjetCandidates,
  jobs2careers: fetchJobs2CareersCandidates,
}

export async function fetchRoutedPublicApiCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: PublicApiFetchOptions = {}
): Promise<AtsJobCandidate[]> {
  const selected = selectJobSources({ poll, location: search, env: options.env })
  const tasks = selected
    .map((source) => {
      const fetcher = NEW_SOURCE_FETCHERS[source]
      if (!fetcher) return null
      const runner = () => fetcher(poll, search, options)
      if (options.health) {
        const role = source === 'reed' || source === 'findwork' || source === 'usajobs' || source === 'careerjet' || source === 'jobs2careers'
          ? 'keyed'
          : 'primary'
        return options.health.track(source, role, runner)
      }
      return runner().catch(() => [])
    })
    .filter((task): task is Promise<AtsJobCandidate[]> => Boolean(task))
  const batches = await Promise.all(tasks)
  return batches.flat()
}
