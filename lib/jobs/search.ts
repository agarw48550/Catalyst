import {
  adzunaConfigured,
  applyListingFilters,
  assembleJobPage,
  buildAdzunaUrl,
  buildJobicyUrl,
  dedupeListings,
  inferWorkplace,
  jobSearchEnvFromProcess,
  joobleConfigured,
  joobleEndpointForLocation,
  parseSalaryAmount,
  sortListings,
  stripHtml,
  type JobListing,
  type JobSearchEnv,
  type JobSearchFilters,
  type JobSearchNotice,
} from './filters'

export interface LiveJobSearchResult {
  ok: boolean
  jobs: JobListing[]
  page: number
  hasMore: boolean
  sources: JobListing['source'][]
  adzunaConfigured: boolean
  notice: JobSearchNotice
}

interface SearchOptions {
  fetchImpl?: typeof fetch
  env?: JobSearchEnv
  now?: number
  /** Return filtered jobs without the public board page slice (for AI match). */
  unpaged?: boolean
  /** Extra Adzuna result pages to fetch when unpaged (page 1 is always included). */
  extraAdzunaPages?: number
  /** Cap for unpaged results. */
  limit?: number
  /** Per-request timeout for Adzuna/Jobicy fetches (match path uses a short budget). */
  timeoutMs?: number
}

function salaryLabel(min?: number | null, max?: number | null, currency?: string | null): string | null {
  if (min == null && max == null) return null
  const unit = currency || ''
  if (min != null && max != null) return `${unit}${min}–${unit}${max}`.trim()
  if (min != null) return `${unit}${min}+`.trim()
  return `up to ${unit}${max}`.trim()
}

function mapAdzuna(job: Record<string, unknown>): JobListing | null {
  const title = String(job.title || '').trim()
  const redirect = String(job.redirect_url || '').trim()
  if (!title || !redirect) return null
  const companyRecord = job.company as { display_name?: string } | undefined
  const locationRecord = job.location as { display_name?: string } | undefined
  const description = stripHtml(String(job.description || ''))
  const location = locationRecord?.display_name || 'India'
  const salaryMin = typeof job.salary_min === 'number' ? job.salary_min : null
  const salaryMax = typeof job.salary_max === 'number' ? job.salary_max : null
  return {
    id: `adzuna-${String(job.id || redirect)}`,
    title,
    company: companyRecord?.display_name || 'Company',
    location,
    description,
    salary: salaryLabel(salaryMin, salaryMax),
    salaryAmount: salaryMin ?? salaryMax,
    postedDate: typeof job.created === 'string' ? job.created : null,
    url: redirect,
    workplace: inferWorkplace(`${title} ${description} ${location}`),
    jobType: typeof job.contract_time === 'string' ? job.contract_time : null,
    level: null,
    source: 'adzuna',
  }
}

function mapJobicy(job: Record<string, unknown>): JobListing | null {
  const title = stripHtml(String(job.jobTitle || '')).trim()
  const url = String(job.url || '').trim()
  if (!title || !url) return null
  const description = stripHtml(String(job.jobDescription || job.jobExcerpt || ''))
  const jobTypes = Array.isArray(job.jobType) ? job.jobType.map(String).join(', ') : null
  const level = typeof job.jobLevel === 'string' ? job.jobLevel : null
  return {
    id: `jobicy-${String(job.id || url)}`,
    title,
    company: stripHtml(String(job.companyName || 'Company')),
    location: String(job.jobGeo || 'Remote'),
    description,
    salary: null,
    salaryAmount: parseSalaryAmount(description),
    postedDate: typeof job.pubDate === 'string' ? job.pubDate : null,
    url,
    workplace: 'remote',
    jobType: jobTypes,
    level,
    source: 'jobicy',
  }
}

function mapJooble(job: Record<string, unknown>): JobListing | null {
  const title = stripHtml(String(job.title || '')).trim()
  const url = String(job.link || job.url || '').trim()
  if (!title || !url) return null
  const description = stripHtml(String(job.snippet || job.description || ''))
  const location = String(job.location || '').trim() || 'See listing'
  return {
    id: `jooble-${String(job.id || url)}`,
    title,
    company: stripHtml(String(job.company || 'Company')),
    location,
    description,
    salary: typeof job.salary === 'string' ? job.salary : null,
    salaryAmount: parseSalaryAmount(typeof job.salary === 'string' ? job.salary : description),
    postedDate: typeof job.updated === 'string' ? job.updated : null,
    url,
    workplace: inferWorkplace(`${title} ${description} ${location}`),
    jobType: typeof job.type === 'string' ? job.type : null,
    level: null,
    source: 'jooble',
  }
}

async function fetchJson(
  fetchImpl: typeof fetch,
  url: string,
  init?: RequestInit,
  timeoutMs = 12_000
): Promise<unknown> {
  const response = await fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CatalystJobResearch/1.0',
      ...(init?.headers || {}),
    },
  })
  if (!response.ok) {
    throw new Error(`Job source returned ${response.status}`)
  }
  return response.json()
}

async function searchAdzuna(
  filters: JobSearchFilters,
  env: JobSearchEnv,
  fetchImpl: typeof fetch,
  timeoutMs?: number
): Promise<{ jobs: JobListing[]; pageFull: boolean }> {
  const payload = (await fetchJson(fetchImpl, buildAdzunaUrl(filters, env), undefined, timeoutMs)) as {
    results?: Record<string, unknown>[]
  }
  const results = Array.isArray(payload.results) ? payload.results : []
  return {
    jobs: results.map(mapAdzuna).filter((job): job is JobListing => Boolean(job)),
    pageFull: results.length >= 50,
  }
}

async function searchJobicy(
  filters: JobSearchFilters,
  env: JobSearchEnv,
  fetchImpl: typeof fetch,
  timeoutMs?: number
): Promise<JobListing[]> {
  const payload = (await fetchJson(
    fetchImpl,
    buildJobicyUrl(filters, env),
    undefined,
    timeoutMs
  )) as {
    jobs?: Record<string, unknown>[]
  }
  const results = Array.isArray(payload.jobs) ? payload.jobs : []
  return results.map(mapJobicy).filter((job): job is JobListing => Boolean(job))
}

async function searchJooble(
  filters: JobSearchFilters,
  env: JobSearchEnv,
  fetchImpl: typeof fetch,
  timeoutMs?: number
): Promise<JobListing[]> {
  const endpoint = joobleEndpointForLocation(filters.location, env)
  if (!endpoint) return []
  const apiUrl = endpoint.apiUrl.replace(/\/+$/, '')
  const fullUrl = `${apiUrl}/${endpoint.apiKey}`
  const payload = (await fetchJson(
    fetchImpl,
    fullUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords: filters.query,
        location: filters.location || '',
        page: String(filters.page || 1),
      }),
    },
    timeoutMs
  )) as { jobs?: Record<string, unknown>[] }
  const results = Array.isArray(payload.jobs) ? payload.jobs : []
  return results.map(mapJooble).filter((job): job is JobListing => Boolean(job))
}

export async function searchLiveJobs(
  filters: JobSearchFilters,
  options: SearchOptions = {}
): Promise<LiveJobSearchResult> {
  const env = options.env ?? jobSearchEnvFromProcess()
  const fetchImpl = options.fetchImpl ?? fetch
  const configured = adzunaConfigured(env)
  const joobleOn = joobleConfigured(env)
  const remoteAllowed = filters.workplace === 'any' || filters.workplace === 'remote'
  const sources: JobListing['source'][] = []
  const collected: JobListing[] = []
  let adzunaPageFull = false
  let failed = 0
  let attempted = 0

  if (!configured && !joobleOn && !remoteAllowed) {
    return {
      ok: true,
      jobs: [],
      page: filters.page,
      hasMore: false,
      sources: [],
      adzunaConfigured: false,
      notice: 'needs_adzuna',
    }
  }

  const tasks: Promise<void>[] = []
  let adzunaSucceeded = false

  const adzunaPages = options.unpaged
    ? Math.max(1, 1 + Math.max(0, options.extraAdzunaPages ?? 0))
    : 1

  const timeoutMs = options.timeoutMs

  if (configured) {
    attempted += 1
    sources.push('adzuna')
    for (let pageNum = 1; pageNum <= adzunaPages; pageNum += 1) {
      tasks.push(
        searchAdzuna({ ...filters, page: pageNum }, env, fetchImpl, timeoutMs)
          .then((result) => {
            adzunaSucceeded = true
            if (pageNum === 1) adzunaPageFull = result.pageFull
            collected.push(...result.jobs)
          })
          .catch(() => {
            // Extra pages are best-effort; only fail Adzuna if every page errors.
          })
      )
    }
  }

  if (joobleOn) {
    attempted += 1
    sources.push('jooble')
    tasks.push(
      searchJooble(filters, env, fetchImpl, timeoutMs)
        .then((jobs) => {
          collected.push(...jobs)
        })
        .catch(() => {
          failed += 1
        })
    )
  }

  if (remoteAllowed) {
    attempted += 1
    sources.push('jobicy')
    tasks.push(
      searchJobicy(filters, env, fetchImpl, timeoutMs)
        .then((jobs) => {
          collected.push(...jobs)
        })
        .catch(() => {
          failed += 1
        })
    )
  }

  await Promise.all(tasks)

  if (configured && !adzunaSucceeded) failed += 1

  if (attempted > 0 && failed === attempted) {
    return {
      ok: false,
      jobs: [],
      page: filters.page,
      hasMore: false,
      sources,
      adzunaConfigured: configured,
      notice: 'error',
    }
  }

  let notice: JobSearchNotice = null
  if ((configured || joobleOn) && remoteAllowed) notice = 'mixed'
  else if (!configured && !joobleOn && remoteAllowed) notice = 'remote_only'

  if (options.unpaged) {
    const filtered = sortListings(
      applyListingFilters(dedupeListings(collected), filters, options.now),
      filters
    )
    const limit = options.limit ?? 50
    return {
      ok: true,
      jobs: filtered.slice(0, limit),
      page: filters.page,
      hasMore: filtered.length > limit || adzunaPageFull,
      sources,
      adzunaConfigured: configured,
      notice,
    }
  }

  const page = assembleJobPage(collected, filters, {
    adzunaPaged: configured,
    adzunaPageFull,
    now: options.now,
  })

  return {
    ok: true,
    jobs: page.jobs,
    page: filters.page,
    hasMore: page.hasMore,
    sources,
    adzunaConfigured: configured,
    notice,
  }
}
