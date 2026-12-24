import { describe, expect, it, vi } from 'vitest'
import type { JobSearchFilters } from '../filters'

const mockGather = vi.fn()

vi.mock('../aggregate', () => ({
  gatherJobCandidatesDetailed: (...args: unknown[]) => mockGather(...args),
}))

describe('searchPublicJobs', () => {
  it('maps keyless gather candidates onto paginated JobListing rows', async () => {
    mockGather.mockResolvedValueOnce({
      candidates: [
        {
          title: 'Product designer',
          company: 'Paper Studio',
          location: 'Singapore',
          description: 'Design product workflows.',
          url: 'https://boards.greenhouse.io/paper/jobs/1',
          jobType: 'Full-Time',
          source: 'greenhouse',
          verifiedRemote: false,
          datePosted: '2026-12-02T00:00:00.000Z',
        },
        {
          title: 'Remote designer',
          company: 'Cloud Co',
          location: 'Remote',
          description: 'Remote design role.',
          url: 'https://remotive.com/remote-jobs/design/2',
          jobType: 'Full-Time',
          source: 'remotive',
          verifiedRemote: true,
        },
      ],
      location: {
        label: 'Singapore',
        country: 'Singapore',
        countryCode: 'SG',
        currency: 'SGD',
        currencySymbol: 'S$',
        raw: 'Singapore',
        source: 'user',
      },
      sourceHealth: [],
    })

    const { searchPublicJobs } = await import('../public-search')
    const filters: JobSearchFilters = {
      query: 'product designer',
      location: 'Singapore',
      workplace: 'any',
      jobType: 'any',
      experience: 'any',
      salaryMin: null,
      salaryMax: null,
      postedWithin: 'any',
      page: 1,
    }

    const result = await searchPublicJobs(filters, { skipValidate: true })

    expect(result.ok).toBe(true)
    expect(result.total).toBe(2)
    expect(result.pageCount).toBe(1)
    expect(result.entryCount).toBeGreaterThanOrEqual(0)
    expect(result.jobs).toHaveLength(2)
    expect(result.jobs[0].source).toBe('web')
    expect(result.jobs[0].title).toBe('Product designer')
    expect(result.jobs[1].workplace).toBe('remote')
    expect(result.location.currency).toBe('SGD')
    expect(result.location.country).toBe('Singapore')
    expect(mockGather).toHaveBeenCalledWith(
      expect.objectContaining({ field: 'product designer', location: 'Singapore' }),
      expect.objectContaining({ skipEnrich: true, skipTavily: true })
    )
  })

  it('returns structured widenNotes and entryCount for experience=any', async () => {
    mockGather.mockResolvedValueOnce({
      candidates: [
        {
          title: 'Junior software engineer',
          company: 'ACME SINGAPORE PTE. LTD.',
          location: 'Singapore',
          description: 'Entry role.',
          url: 'https://boards.greenhouse.io/acme/jobs/9',
          jobType: 'Full-Time',
          source: 'greenhouse',
          verifiedRemote: false,
        },
        {
          title: 'Staff engineer',
          company: 'Other Co',
          location: 'Singapore',
          description: 'Senior role.',
          url: 'https://boards.greenhouse.io/other/jobs/10',
          jobType: 'Full-Time',
          source: 'greenhouse',
          verifiedRemote: false,
        },
      ],
      kindNote: null,
      location: {
        label: 'Singapore',
        country: 'Singapore',
        countryCode: 'SG',
        currency: 'SGD',
        currencySymbol: 'S$',
        raw: 'Singapore',
        source: 'user',
        widenNotes: [{ type: 'no_jobs_country', place: 'Jurong', scope: 'Singapore' }],
        widenNote: 'No jobs near Jurong; showing roles across Singapore.',
      },
      sourceHealth: [],
    })

    const { searchPublicJobs } = await import('../public-search')
    const result = await searchPublicJobs(
      {
        query: 'software engineer',
        location: 'Jurong',
        workplace: 'any',
        jobType: 'any',
        experience: 'any',
        salaryMin: null,
        salaryMax: null,
        postedWithin: 'any',
        page: 1,
      },
      { skipValidate: true }
    )

    expect(result.ok).toBe(true)
    expect(result.widenNotes?.[0]).toMatchObject({ type: 'no_jobs_country', place: 'Jurong' })
    expect(result.entryCount).toBe(1)
    expect(result.jobs.some((job) => /Acme Singapore/i.test(job.company))).toBe(true)
  })
})

