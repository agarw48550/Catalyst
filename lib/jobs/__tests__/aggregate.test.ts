import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPageEnrichCache } from '../page-enrich'
import { clearJobSourceCache } from '../source-cache'

const {
  mockSearchTavily,
  mockSearchLiveJobs,
  mockFetchAts,
  mockFetchMcf,
  mockFetchRemotive,
  mockFetchHimalayas,
  mockFetchArbeitnow,
} = vi.hoisted(() => ({
  mockSearchTavily: vi.fn(),
  mockSearchLiveJobs: vi.fn(),
  mockFetchAts: vi.fn(async (): Promise<
    Array<{
      title: string
      company: string
      location: string
      description: string
      url: string
      jobType: string | null
      source: string
      datePosted?: string
    }>
  > => []),
  mockFetchMcf: vi.fn(async (): Promise<
    Array<{
      title: string
      company: string
      location: string
      description: string
      url: string
      jobType: string | null
      source: string
      datePosted?: string
    }>
  > => []),
  mockFetchRemotive: vi.fn(async (): Promise<
    Array<{
      title: string
      company: string
      location: string
      description: string
      url: string
      jobType: string | null
      source: string
      datePosted?: string
      verifiedRemote?: boolean
    }>
  > => []),
  mockFetchHimalayas: vi.fn(async (): Promise<
    Array<{
      title: string
      company: string
      location: string
      description: string
      url: string
      jobType: string | null
      source: string
      datePosted?: string
      verifiedRemote?: boolean
    }>
  > => []),
  mockFetchArbeitnow: vi.fn(async (): Promise<
    Array<{
      title: string
      company: string
      location: string
      description: string
      url: string
      jobType: string | null
      source: string
      datePosted?: string
      verifiedRemote?: boolean
    }>
  > => []),
}))

vi.mock('@/lib/search/tavily', () => ({
  searchTavily: mockSearchTavily,
}))

vi.mock('@/lib/search/duckduckgo', () => ({
  searchDuckDuckGo: vi.fn(async () => []),
}))

vi.mock('../search', () => ({
  searchLiveJobs: mockSearchLiveJobs,
}))

vi.mock('../ats-boards', () => ({
  fetchAtsSeedCandidates: mockFetchAts,
  fetchMyCareersFutureCandidates: mockFetchMcf,
  fetchRemotiveCandidates: mockFetchRemotive,
}))

vi.mock('../remote-boards', () => ({
  fetchHimalayasCandidates: mockFetchHimalayas,
  fetchArbeitnowCandidates: mockFetchArbeitnow,
}))

vi.mock('../public-job-apis', () => ({
  fetchRoutedPublicApiCandidates: vi.fn(async () => []),
}))

vi.mock('@/lib/search/brave', () => ({
  braveConfigured: () => false,
  searchBrave: vi.fn(async () => []),
}))

vi.mock('../location-context', async () => {
  const actual = await vi.importActual<typeof import('../location-context')>('../location-context')
  return {
    ...actual,
    resolveSearchLocation: vi.fn(async (input: { userLocation?: string | null }) => {
      const raw = (input.userLocation || '').trim() || 'India'
      const countryCode = actual.countryCodeFromText(raw)
      const money =
        countryCode === 'SG'
          ? { currency: 'SGD', symbol: 'S$' }
          : countryCode === 'IN'
            ? { currency: 'INR', symbol: '₹' }
            : { currency: 'USD', symbol: '$' }
      return {
        raw,
        label: raw || 'India',
        city: raw.split(',')[0] || raw,
        country: countryCode === 'SG' ? 'Singapore' : countryCode === 'IN' ? 'India' : undefined,
        countryCode,
        currency: money.currency,
        currencySymbol: money.symbol,
        source: 'user' as const,
      }
    }),
  }
})

import {
  applySuggestionToPoll,
  emptyMatchSuggestions,
  fieldSearchVariants,
  filterCandidatesWithStats,
  gatherJobCandidates,
  gatherJobCandidatesDetailed,
  inferListingJobType,
  locationFitsPoll,
} from '../aggregate'
import { SG_SWE_INTERNSHIP_FIXTURES, SG_SWE_JOB_FIXTURES } from './fixtures/sg-swe-listings'

describe('gatherJobCandidates', () => {
  beforeEach(() => {
    clearPageEnrichCache()
    clearJobSourceCache()
    vi.clearAllMocks()
    mockFetchAts.mockResolvedValue([])
    mockFetchMcf.mockResolvedValue([])
    mockFetchRemotive.mockResolvedValue([])
    mockFetchHimalayas.mockResolvedValue([])
    mockFetchArbeitnow.mockResolvedValue([])
    process.env.TAVILY_API_KEY = 'test-tavily'
  })

  it('returns 6+ matches from keyless structured sources without Tavily', async () => {
    delete process.env.TAVILY_API_KEY
    const structured = Array.from({ length: 8 }, (_, index) => ({
      title: `Software Engineer ${index + 1}`,
      company: `Employer ${index + 1}`,
      location: 'Singapore',
      description: `Build products at Employer ${index + 1} in Singapore.`,
      url: `https://boards.greenhouse.io/govtech/jobs/${1000 + index}`,
      jobType: 'full_time',
      source: 'greenhouse',
      datePosted: '2026-12-01T00:00:00.000Z',
    }))
    mockFetchAts.mockResolvedValue(structured.slice(0, 4))
    mockFetchMcf.mockResolvedValue(
      structured.slice(4).map((row, index) => ({
        ...row,
        source: 'mycareersfuture',
        url: `https://www.mycareersfuture.gov.sg/job/uuid-${index}`,
      }))
    )
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockRejectedValue(new Error('TAVILY unset'))

    const detailed = await gatherJobCandidatesDetailed(
      {
        kind: 'job',
        field: 'software engineer',
        location: 'Singapore',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { skipEnrich: true, skipTavily: true }
    )

    expect(detailed.candidates.length).toBeGreaterThanOrEqual(6)
    expect(mockSearchTavily).not.toHaveBeenCalled()
    expect(detailed.sourceHealth).toBeTypeOf('object')
    expect(detailed.location.countryCode).toBe('SG')
  })

  it('dedupes listings by URL across boards and web search', async () => {
    mockSearchLiveJobs.mockResolvedValue({
      jobs: [
        {
          title: 'Product Design Intern',
          company: 'Paperfold',
          location: 'Remote',
          description: 'Design work',
          url: 'https://example.com/jobs/1',
          jobType: 'internship',
          source: 'jobicy',
        },
      ],
    })
    mockSearchTavily.mockResolvedValue([
      { title: 'Product Design Intern', url: 'https://example.com/jobs/1', content: 'Design internship' },
      { title: 'Product Design Intern copy', url: 'https://example.com/jobs/1/', content: 'Duplicate' },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'internship',
        field: 'product design',
        location: 'Remote',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { skipEnrich: true }
    )
    expect(candidates).toHaveLength(1)
    expect(candidates[0].url).toContain('example.com/jobs/1')
  })

  it('strips markdown and drops senior web results for under-18 internship searches', async () => {
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockResolvedValue([
      {
        title: '## Senior Data Analyst',
        url: 'https://jobs.example.com/senior-analyst',
        content: '### Requires 6+ years\n\nLead the analytics team',
      },
      {
        title: 'Top 10 internships guide',
        url: 'https://blog.example.com/guides/internships',
        content: 'A roundup of roles',
      },
      {
        title: 'Product Design Intern at Paperfold',
        url: 'https://jobs.example.com/design-intern',
        content: '## About the role\n\nWork with designers.',
      },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'internship',
        field: 'product design',
        location: 'India',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { age: 16, skipEnrich: true }
    )

    expect(candidates).toHaveLength(1)
    expect(candidates[0].title).toMatch(/Product Design Intern/)
    expect(candidates[0].description).not.toMatch(/#/)
  })

  it('blocks Facebook and Barristery-style non-listings', async () => {
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockResolvedValue([
      {
        title: 'Oladapo Olawale on Facebook: "REMOTE RECRUITMENT DATA ANALYST…"',
        url: 'https://www.facebook.com/groups/1/posts/2',
        content: 'Email teen@gmail.com',
      },
      {
        title: 'Analyst Job 2026 - Apply Online',
        url: 'https://barristery.in/jobs/analyst-2026',
        content: 'Apply Online',
      },
      {
        title: 'Product Design Intern at Paperfold',
        url: 'https://jobs.example.com/design-intern',
        content: 'Join our product team',
      },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'internship',
        field: 'design',
        location: 'India',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { age: 16, skipEnrich: true }
    )

    expect(candidates).toHaveLength(1)
    expect(candidates[0].url).toContain('jobs.example.com')
  })

  it('widens to related titles and remote when the first pass is empty', async () => {
    mockSearchLiveJobs.mockImplementation(async (filters: { query: string; workplace: string }) => {
      if (/junior data analyst|data analyst intern|entry level data analyst/i.test(filters.query)) {
        return {
          jobs: [
            {
              title: 'Junior Data Analyst',
              company: 'Insight Co',
              location: 'Remote',
              description: 'Entry analytics role',
              url: 'https://jobs.example.com/junior-data-analyst',
              jobType: 'full_time',
              source: 'jobicy',
            },
          ],
        }
      }
      return { jobs: [] }
    })
    mockSearchTavily.mockResolvedValue([])

    const candidates = await gatherJobCandidates(
      {
        kind: 'job',
        field: 'data analyst',
        location: 'Remote',
        workplace: 'remote',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { skipEnrich: true }
    )

    expect(candidates.some((candidate) => /junior data analyst/i.test(candidate.title))).toBe(true)
    expect(mockSearchLiveJobs.mock.calls.length).toBeGreaterThan(1)
  })

  it('suggests broader searches when match results are empty without repeating Remote', () => {
    const remotePoll = {
      kind: 'job' as const,
      field: 'data analyst',
      location: 'Remote',
      workplace: 'remote' as const,
      experience: 'entry' as const,
      skills: '',
      startTiming: 'flexible' as const,
      language: 'en' as const,
    }
    expect(emptyMatchSuggestions(remotePoll)).toEqual(
      expect.arrayContaining(['Broaden the location', 'junior data analyst', 'data analyst intern'])
    )
    expect(emptyMatchSuggestions(remotePoll)).not.toEqual(expect.arrayContaining(['Try Remote']))
    expect(
      emptyMatchSuggestions({ ...remotePoll, location: 'Singapore', workplace: 'any' })
    ).toEqual(expect.arrayContaining(['Try Remote']))
    expect(applySuggestionToPoll(remotePoll, 'Try Remote')).toMatchObject({
      workplace: 'remote',
      location: 'Remote',
    })
  })

  it('keeps a single TELECOMMUTE / Remote-titled listing for Remote searches', async () => {
    mockSearchLiveJobs.mockResolvedValue({
      jobs: [
        {
          title: 'Remote Data Analyst',
          company: 'NTT DATA',
          location: 'Remote',
          description: 'Fully remote data analyst supporting enterprise clients.',
          url: 'https://jobs.lever.co/nttdata/1',
          jobType: 'full_time',
          source: 'jobicy',
          workplace: 'remote',
          postedDate: '2026-11-01',
        },
      ],
    })
    mockSearchTavily.mockResolvedValue([])

    const candidates = await gatherJobCandidates(
      {
        kind: 'job',
        field: 'data analyst',
        location: 'Remote',
        workplace: 'remote',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { skipEnrich: true }
    )

    expect(candidates.length).toBeGreaterThanOrEqual(1)
    expect(candidates.some((candidate) => candidate.verifiedRemote)).toBe(true)
    expect(candidates[0]?.company).toMatch(/NTT DATA/i)

    const { stats } = filterCandidatesWithStats(
      candidates,
      {
        kind: 'job',
        field: 'data analyst',
        location: 'Remote',
        workplace: 'remote',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      null,
      'test-stages'
    )
    expect(stats.kept).toBeGreaterThanOrEqual(1)
    expect(stats.verifiedRemote).toBeGreaterThanOrEqual(1)
  })

  it('does not stamp poll Remote onto non-remote listings and prefers ATS URLs', async () => {
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockResolvedValue([
      {
        title: 'Data Analyst Hiring Alert » Apply Today',
        url: 'https://apply.jobnewspost.com/jobs/spam',
        content: 'Apply now for data analyst',
      },
      {
        title: 'Data Analyst',
        url: 'https://boards.greenhouse.io/acme/jobs/99',
        content: 'Office-based analyst role in Chicago, IL supporting finance.',
      },
      {
        title: 'Remote Data Analyst',
        url: 'https://jobs.lever.co/paper/1',
        content: 'Fully remote data analyst role for a distributed team.',
      },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'job',
        field: 'data analyst',
        location: 'Remote',
        workplace: 'remote',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      {
        skipEnrich: false,
        fetchImpl: (async (url: string | URL | Request) => {
          const href = String(url)
          if (/greenhouse/i.test(href)) {
            return new Response(
              `<script type="application/ld+json">${JSON.stringify({
                '@type': 'JobPosting',
                title: 'Data Analyst',
                description: 'Office-based analyst role in Chicago supporting finance.',
                hiringOrganization: { name: 'Acme' },
                jobLocation: {
                  address: { addressLocality: 'Chicago', addressRegion: 'IL' },
                },
              })}</script>`,
              { status: 200 }
            )
          }
          if (/lever/i.test(href)) {
            return new Response(
              `<script type="application/ld+json">${JSON.stringify({
                '@type': 'JobPosting',
                title: 'Remote Data Analyst',
                description: 'Fully remote data analyst role for a distributed team.',
                hiringOrganization: { name: 'Paper' },
                jobLocationType: 'TELECOMMUTE',
              })}</script>`,
              { status: 200 }
            )
          }
          return new Response('Sign in to continue', { status: 200 })
        }) as typeof fetch,
      }
    )

    expect(candidates.every((candidate) => !/jobnewspost/i.test(candidate.url))).toBe(true)
    const remote = candidates.find((candidate) => /lever\.co/i.test(candidate.url))
    const chicago = candidates.find((candidate) => /greenhouse/i.test(candidate.url))
    expect(remote?.verifiedRemote).toBe(true)
    expect(remote?.location).toMatch(/remote/i)
    expect(chicago?.location).toMatch(/^Not remote:/i)
    expect(chicago?.location).toMatch(/Chicago/i)
    expect(candidates[0]?.url).toMatch(/lever\.co|greenhouse/i)
  })

  it('drops a Taguig Glassdoor card from a Singapore search and caps Glassdoor', () => {
    const singapore = {
      kind: 'internship' as const,
      field: 'marketing',
      location: 'Singapore',
      workplace: 'any' as const,
      experience: 'entry' as const,
      skills: '',
      startTiming: 'flexible' as const,
      language: 'en' as const,
    }
    const base = {
      company: 'Acme',
      jobType: 'internship',
      source: 'web',
      description: 'Marketing internship supporting campaign work.',
    }
    const { kept, stats } = filterCandidatesWithStats(
      [
        {
          ...base,
          title: 'Marketing Intern',
          location: 'Singapore',
          url: 'https://jobs.lever.co/csit/1',
        },
        {
          ...base,
          title: 'Marketing Intern — Taguig, Philippines',
          location: 'Taguig, Philippines',
          url: 'https://www.glassdoor.sg/job-listing/marketing-intern-taguig',
        },
        {
          ...base,
          title: 'Marketing Intern',
          location: '',
          url: 'https://www.glassdoor.sg/job-listing/taguig-marketing-intern',
        },
      ],
      singapore,
      16,
      'location-test'
    )
    expect(kept.map((item) => item.url)).toEqual(['https://jobs.lever.co/csit/1'])
    expect(stats.location).toBeGreaterThanOrEqual(2)
  })

  it('drops a Remote Glassdoor card from a Singapore city search', () => {
    const { kept } = filterCandidatesWithStats(
      [
        {
          title: 'Software Engineer Intern',
          company: 'CertiCode',
          location: 'Remote',
          description: 'Remote software internship.',
          url: 'https://www.glassdoor.sg/job-listing/certicode-remote',
          jobType: 'internship',
          source: 'web',
          verifiedRemote: true,
        },
        {
          title: 'Software Engineer Intern',
          company: 'CSIT',
          location: 'Singapore',
          description: 'On-site internship in Singapore.',
          url: 'https://jobs.lever.co/csit/2',
          jobType: 'internship',
          source: 'web',
        },
      ],
      {
        kind: 'internship',
        field: 'software engineering',
        location: 'Singapore',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      16,
      'remote-city'
    )
    expect(kept.map((item) => item.company)).toEqual(['CSIT'])
  })

  it('infers full-time when a role is tagged internship but reads permanent', () => {
    expect(
      inferListingJobType({
        title: 'Information Systems Engineer — DSO National Laboratories',
        description: 'This is a full-time permanent engineering role for experienced hires.',
        declared: 'internship',
        pollKind: 'internship',
      })
    ).toBe('full_time')
  })

  it('infers full-time for regular engineer titles even when the poll kind is internship', () => {
    expect(
      inferListingJobType({
        title: 'Information Systems Engineer — DSO National Laboratories',
        description: 'Join our defence science teams in Singapore.',
        declared: 'internship',
        pollKind: 'internship',
      })
    ).toBe('full_time')
  })

  it('filters internship searches away from full-time cards and the reverse', () => {
    const internshipPoll = {
      kind: 'internship' as const,
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any' as const,
      skills: '',
      language: 'en' as const,
    }
    const { kept: internKept } = filterCandidatesWithStats(
      [
        {
          title: 'Software Engineering Intern',
          company: 'LocalCo',
          location: 'Singapore',
          description: '3-month internship in Singapore.',
          url: 'https://jobs.lever.co/localco/intern',
          jobType: 'internship',
          source: 'web',
        },
        {
          title: 'Software Engineer — Razer',
          company: 'Razer',
          location: 'Singapore',
          description: 'Full-time permanent software engineer role in Singapore.',
          url: 'https://jobs.lever.co/razer/ft',
          jobType: 'full_time',
          source: 'web',
        },
      ],
      internshipPoll,
      22,
      'kind-internship'
    )
    expect(internKept.map((item) => item.company)).toEqual(['LocalCo'])

    const jobPoll = { ...internshipPoll, kind: 'job' as const }
    const { kept: jobKept } = filterCandidatesWithStats(
      [
        {
          title: 'Software Engineering Intern',
          company: 'LocalCo',
          location: 'Singapore',
          description: '3-month internship in Singapore.',
          url: 'https://jobs.lever.co/localco/intern',
          jobType: 'internship',
          source: 'web',
        },
        {
          title: 'Software Engineer — Razer',
          company: 'Razer',
          location: 'Singapore',
          description: 'Full-time permanent software engineer role in Singapore.',
          url: 'https://jobs.lever.co/razer/ft',
          jobType: 'full_time',
          source: 'web',
        },
      ],
      jobPoll,
      22,
      'kind-job'
    )
    expect(jobKept.map((item) => item.company)).toEqual(['Razer'])
  })

  it('rejects Job in Islamabad text even when the structured location looks empty', () => {
    expect(
      locationFitsPoll(
        {
          title: 'Micro Agility Services Software Engineer Job in Islamabad',
          company: 'Micro Agility Services',
          location: '',
          description: 'Join our Islamabad delivery centre.',
          url: 'https://www.glassdoor.sg/job-listing/x',
          jobType: 'full_time',
          source: 'web',
        },
        {
          kind: 'job',
          field: 'software engineering',
          location: 'Singapore',
          workplace: 'any',
          skills: '',
          language: 'en',
        }
      )
    ).toBe(false)
  })

  it('drops Islamabad title leaks even on glassdoor.sg URLs from a Singapore search', () => {
    const singapore = {
      kind: 'job' as const,
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any' as const,
      experience: 'entry' as const,
      skills: '',
      startTiming: 'flexible' as const,
      language: 'en' as const,
    }
    const { kept } = filterCandidatesWithStats(
      [
        {
          title: 'Software Engineer',
          company: 'LocalCo',
          location: 'Singapore',
          description: 'Build tools in Singapore. Full-time permanent role.',
          url: 'https://jobs.lever.co/localco/1',
          jobType: 'full_time',
          source: 'web',
        },
        {
          title: 'Micro Agility Services Software Engineer Job in Islamabad',
          company: 'Microagility Services',
          location: '',
          description: 'Full-time software role based in Islamabad, Pakistan.',
          url: 'https://www.glassdoor.sg/job-listing/micro-agility-islamabad',
          jobType: 'full_time',
          source: 'web',
        },
        {
          title: 'Software Engineer',
          company: 'Micro Agility Services',
          location: 'Singapore',
          description: 'Delivery centre hiring for Islamabad squad.',
          url: 'https://www.glassdoor.sg/job-listing/js_joblisting.htm',
          jobType: 'full_time',
          source: 'web',
        },
      ],
      singapore,
      22,
      'islamabad-leak'
    )
    expect(kept.map((item) => item.company)).toEqual(['LocalCo'])
  })

  it('drops Cape Town and empty-place foreign cards from a Singapore search', () => {
    const singapore = {
      kind: 'internship' as const,
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any' as const,
      experience: 'entry' as const,
      skills: '',
      startTiming: 'flexible' as const,
      language: 'en' as const,
    }
    const { kept, stats } = filterCandidatesWithStats(
      [
        {
          title: 'Software Engineer Intern',
          company: 'LocalCo',
          location: 'Singapore',
          description: 'Build tools in Singapore.',
          url: 'https://jobs.lever.co/localco/1',
          jobType: 'internship',
          source: 'web',
        },
        {
          title: 'Software Engineer Intern',
          company: 'CapeSoft',
          location: 'Cape Town',
          description: 'Join our Cape Town studio.',
          url: 'https://boards.greenhouse.io/capesoft/jobs/1',
          jobType: 'internship',
          source: 'web',
        },
        {
          title: 'Design Intern — Cape Town studio',
          company: 'Elsewhere',
          location: '',
          description: 'Summer placement in Cape Town, South Africa.',
          url: 'https://www.glassdoor.sg/job-listing/cape-town-design',
          jobType: 'internship',
          source: 'web',
        },
      ],
      singapore,
      16,
      'cape-town-leak'
    )
    expect(kept.map((item) => item.company)).toEqual(['LocalCo'])
    expect(kept.some((item) => /cape|elsewhere/i.test(item.company))).toBe(false)
    expect(stats.location + stats.irrelevant).toBeGreaterThanOrEqual(2)
  })

  it('keeps at least 6 real SG software engineering listings from recorded fixtures', () => {
    const singaporeJob = {
      kind: 'job' as const,
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any' as const,
      experience: 'entry' as const,
      skills: '',
      startTiming: 'flexible' as const,
      language: 'en' as const,
    }
    const singaporeIntern = {
      ...singaporeJob,
      kind: 'internship' as const,
    }

    const { kept: jobs, stats: jobStats } = filterCandidatesWithStats(
      SG_SWE_JOB_FIXTURES,
      singaporeJob,
      22,
      'sg-swe-jobs'
    )
    expect(jobs.length).toBeGreaterThanOrEqual(6)
    expect(jobs.length).toBeLessThanOrEqual(12)
    expect(jobs.every((item) => !/islamabad|netherlands|blocktech/i.test(`${item.title} ${item.company}`))).toBe(
      true
    )
    expect(jobs.some((item) => /backend engineer|full stack|frontend|platform|junior|swe|developer/i.test(item.title))).toBe(
      true
    )
    expect(jobs.some((item) => /lazada|ninja van/i.test(item.company))).toBe(true)
    expect(jobStats.drops.some((drop) => drop.reason === 'location' && /islamabad|netherlands/i.test(drop.title))).toBe(
      true
    )

    const { kept: interns, stats: internStats } = filterCandidatesWithStats(
      SG_SWE_INTERNSHIP_FIXTURES,
      singaporeIntern,
      22,
      'sg-swe-interns'
    )
    expect(interns.length).toBeGreaterThanOrEqual(6)
    expect(interns.length).toBeLessThanOrEqual(16)
    expect(interns.filter((item) => /csit/i.test(item.company)).length).toBeGreaterThanOrEqual(3)
    expect(interns.every((item) => /\b(?:intern(?:ship)?|trainee|attachment)\b/i.test(`${item.title} ${item.description} ${item.url} ${item.jobType || ''}`))).toBe(true)
    expect(internStats.closedStale).toBe(0)
  })

  it('keeps ATS listings without Singapore in the snippet for SG software searches', () => {
    const poll = {
      kind: 'job' as const,
      field: 'software engineering',
      location: 'Singapore',
      workplace: 'any' as const,
      skills: '',
      language: 'en' as const,
    }
    expect(
      locationFitsPoll(
        {
          title: 'Software Engineer',
          company: 'Grab',
          location: '',
          description: 'Build backend services for rides.',
          url: 'https://jobs.lever.co/grab/swe-volume',
          jobType: 'full_time',
          source: 'web',
        },
        poll
      )
    ).toBe(true)
    expect(
      locationFitsPoll(
        {
          title: 'Software Engineer',
          company: 'Block Tech',
          location: '',
          description: 'Internship in Amsterdam office.',
          url: 'https://jobs.lever.co/blocktech/nl-1',
          jobType: 'internship',
          source: 'web',
        },
        poll
      )
    ).toBe(false)
  })

  it('widens data science searches with scientist, analyst, and ML variants', () => {
    const variants = fieldSearchVariants('data science', 'job')
    expect(variants.some((item) => /data scientist/i.test(item))).toBe(true)
    expect(variants.some((item) => /data analyst/i.test(item))).toBe(true)
    expect(variants.some((item) => /machine learning|ml engineer/i.test(item))).toBe(true)
    expect(fieldSearchVariants('data science', 'internship').some((item) => /intern/i.test(item))).toBe(
      true
    )
  })

  it('rejects Netherlands title cues from Singapore searches', () => {
    expect(
      locationFitsPoll(
        {
          title: "Block Tech (Netherlands) hiring Software Engineer | Internship | Summer '27",
          company: 'Block Tech',
          location: 'Singapore',
          description: 'Summer internship.',
          url: 'https://www.glassdoor.sg/job-listing/blocktech-netherlands',
          jobType: 'internship',
          source: 'web',
        },
        {
          kind: 'job',
          field: 'software engineering',
          location: 'Singapore',
          workplace: 'any',
          skills: '',
          language: 'en',
        }
      )
    ).toBe(false)
  })
})
