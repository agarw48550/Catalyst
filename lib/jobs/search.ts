import {
  adzunaConfigured,
  assembleJobPage,
  buildAdzunaUrl,
  buildJobicyUrl,
  inferWorkplace,
  jobSearchEnvFromProcess,
  parseSalaryAmount,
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

async function fetchJson(
  fetchImpl: typeof fetch,
  url: string,
  init?: RequestInit
): Promise<unknown> {
  const response = await fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(12000),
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
  fetchImpl: typeof fetch
): Promise<{ jobs: JobListing[]; pageFull: boolean }> {
  const payload = (await fetchJson(fetchImpl, buildAdzunaUrl(filters, env))) as {
    results?: Record<string, unknown>[]
  }
  const results = Array.isArray(payload.results) ? payload.results : []
  return {
    jobs: results.map(mapAdzuna).filter((job): job is JobListing => Boolean(job)),
    pageFull: results.length >= 20,
  }
}

async function searchJobicy(
  filters: JobSearchFilters,
  env: JobSearchEnv,
  fetchImpl: typeof fetch
): Promise<JobListing[]> {
  const payload = (await fetchJson(fetchImpl, buildJobicyUrl(filters, env))) as {
    jobs?: Record<string, unknown>[]
  }
  const results = Array.isArray(payload.jobs) ? payload.jobs : []
  return results.map(mapJobicy).filter((job): job is JobListing => Boolean(job))
}

export async function searchLiveJobs(
  filters: JobSearchFilters,
  options: SearchOptions = {}
): Promise<LiveJobSearchResult> {
  const env = options.env ?? jobSearchEnvFromProcess()
  const fetchImpl = options.fetchImpl ?? fetch
  const configured = adzunaConfigured(env)
  const remoteAllowed = filters.workplace === 'any' || filters.workplace === 'remote'
  const sources: JobListing['source'][] = []
  const collected: JobListing[] = []
  let adzunaPageFull = false
  let failed = 0
  let attempted = 0

  if (!configured && !remoteAllowed) {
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

  if (configured) {
    attempted += 1
    sources.push('adzuna')
    tasks.push(
      searchAdzuna({ ...filters, page: 1 }, env, fetchImpl)
        .then((result) => {
          adzunaPageFull = result.pageFull
          collected.push(...result.jobs)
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
      searchJobicy(filters, env, fetchImpl)
        .then((jobs) => {
          collected.push(...jobs)
        })
        .catch(() => {
          failed += 1
        })
    )
  }

  await Promise.all(tasks)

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

  const page = assembleJobPage(collected, filters, {
    adzunaPaged: configured,
    adzunaPageFull,
    now: options.now,
  })

  let notice: JobSearchNotice = null
  if (configured && remoteAllowed) notice = 'mixed'
  else if (!configured && remoteAllowed) notice = 'remote_only'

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
