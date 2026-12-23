import { describe, expect, it, vi } from 'vitest'
import { searchLiveJobs } from '../search'
import type { JobSearchEnv, JobSearchFilters } from '../filters'

const env: JobSearchEnv = {
  adzunaAppId: '',
  adzunaApiKey: '',
  adzunaApiUrl: 'https://api.adzuna.com/v1/api',
  adzunaCountry: 'in',
  jobicyApiUrl: 'https://jobicy.com/api/v2/remote-jobs',
  joobleApiKey: '',
  joobleApiUrl: 'https://jooble.org/api',
}

const filters: JobSearchFilters = {
  query: 'product designer',
  location: '',
  workplace: 'remote',
  jobType: 'any',
  experience: 'any',
  salaryMin: null,
  salaryMax: null,
  postedWithin: 'any',
  page: 1,
}

describe('searchLiveJobs', () => {
  it('asks for an Adzuna key before pretending on-site search works', async () => {
    const fetchImpl = vi.fn()
    const result = await searchLiveJobs(
      { ...filters, workplace: 'onsite' },
      { env, fetchImpl }
    )

    expect(fetchImpl).not.toHaveBeenCalled()
    expect(result.notice).toBe('needs_adzuna')
    expect(result.jobs).toEqual([])
    expect(result.adzunaConfigured).toBe(false)
  })

  it('filters a keyless remote feed down to the query', async () => {
    const fetchImpl = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          jobs: [
            {
              id: 11,
              url: 'https://jobicy.com/jobs/11-product-designer',
              jobTitle: 'Product designer',
              companyName: 'Paper Studio',
              jobGeo: 'India',
              jobType: ['Full-Time'],
              jobLevel: 'Mid',
              jobExcerpt: 'Design product workflows.',
              pubDate: '2026-12-02T00:00:00.000Z',
            },
            {
              id: 12,
              url: 'https://jobicy.com/jobs/12-accountant',
              jobTitle: 'Accountant',
              companyName: 'Ledger',
              jobGeo: 'India',
              jobType: ['Full-Time'],
              jobExcerpt: 'Close the monthly books.',
              pubDate: '2026-12-02T00:00:00.000Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })

    const result = await searchLiveJobs(filters, { env, fetchImpl })

    expect(result.ok).toBe(true)
    expect(result.notice).toBe('remote_only')
    expect(result.jobs.map((job) => job.title)).toEqual(['Product designer'])
    expect(result.jobs[0].source).toBe('jobicy')
    expect(result.jobs[0].description).toBe('Design product workflows.')
    const firstUrl = fetchImpl.mock.calls.at(0)?.at(0)
    expect(String(firstUrl)).toContain('count=100')
  })

  it('reports a clear failure when every source errors', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 503 }))
    const result = await searchLiveJobs(filters, { env, fetchImpl })

    expect(result.ok).toBe(false)
    expect(result.notice).toBe('error')
    expect(result.jobs).toEqual([])
  })
})
