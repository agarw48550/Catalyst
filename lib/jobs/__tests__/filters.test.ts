import { describe, expect, it } from 'vitest'
import {
  applyListingFilters,
  assembleJobPage,
  buildAdzunaUrl,
  buildJobicyUrl,
  buildKeywordQuery,
  parseJobSearchFilters,
  parseSalaryAmount,
  sortListings,
  cleanListingText,
  looksLikeJobListing,
  listingLooksUnder18Blocked,
  listingLooksUnder18Friendly,
  shouldDropForYouthOrInternship,
  stripHtml,
  under18ListingScore,
  type JobListing,
  type JobSearchEnv,
  type JobSearchFilters,
} from '../filters'

const env: JobSearchEnv = {
  adzunaAppId: 'app',
  adzunaApiKey: 'secret-key',
  adzunaApiUrl: 'https://api.adzuna.com/v1/api',
  adzunaCountry: 'in',
  jobicyApiUrl: 'https://jobicy.com/api/v2/remote-jobs',
  joobleApiKey: '',
  joobleApiUrl: 'https://jooble.org/api',
}

function filters(overrides: Partial<JobSearchFilters> = {}): JobSearchFilters {
  return {
    query: 'product designer',
    location: '',
    workplace: 'any',
    jobType: 'any',
    experience: 'any',
    salaryMin: null,
    salaryMax: null,
    postedWithin: 'any',
    page: 1,
    ...overrides,
  }
}

function listing(overrides: Partial<JobListing> = {}): JobListing {
  return {
    id: '1',
    title: 'Product designer',
    company: 'Paper Studio',
    location: 'Bengaluru',
    description: 'Design product flows for a remote team.',
    salary: null,
    salaryAmount: null,
    postedDate: '2026-12-01T00:00:00.000Z',
    url: 'https://jobs.example/1',
    workplace: 'remote',
    jobType: 'Full-time',
    level: null,
    source: 'jobicy',
    ...overrides,
  }
}

describe('parseJobSearchFilters', () => {
  it('requires a real query and normalizes filters', () => {
    expect(parseJobSearchFilters({ query: 'a' }).ok).toBe(false)

    const parsed = parseJobSearchFilters({
      query: '  nurse  ',
      location: 'Pune',
      workplace: 'hybrid',
      jobType: 'contract',
      experience: 'senior',
      salaryMin: '900000',
      salaryMax: '400000',
      postedWithin: '7',
      page: '3',
    })

    expect(parsed).toEqual({
      ok: true,
      filters: {
        query: 'nurse',
        location: 'Pune',
        workplace: 'hybrid',
        jobType: 'contract',
        experience: 'senior',
        salaryMin: 400000,
        salaryMax: 900000,
        postedWithin: '7',
        page: 3,
      },
    })
  })

  it('falls back when a filter value is unknown', () => {
    const parsed = parseJobSearchFilters({ query: 'analyst', workplace: 'moon', page: '0' })
    expect(parsed.ok && parsed.filters.workplace).toBe('any')
    expect(parsed.ok && parsed.filters.page).toBe(1)
  })
})

describe('salary and query builders', () => {
  it('decodes listing entities and keeps a phrase match honest', () => {
    expect(stripHtml('hims &#038; hers')).toBe('hims & hers')
    const scattered = listing({
      id: 'scattered',
      title: 'Campaign manager',
      description: 'A product team and a designer are mentioned apart.',
      url: 'https://jobs.example/scattered',
    })
    const phrase = listing({
      id: 'phrase',
      title: 'Campaign manager',
      description: 'We need a product designer for the launch.',
      url: 'https://jobs.example/phrase',
    })
    const matched = applyListingFilters([scattered, phrase], filters(), Date.parse('2026-12-04T00:00:00.000Z'))
    expect(matched.map((job) => job.id)).toEqual(['phrase'])
    const buried = listing({
      id: 'buried',
      title: 'Head of growth',
      description: 'The team includes an engineer.',
      url: 'https://jobs.example/buried',
    })
    const titled = listing({
      id: 'titled',
      title: 'Support engineer',
      url: 'https://jobs.example/titled',
    })
    const single = applyListingFilters([buried, titled], filters({ query: 'engineer' }), Date.parse('2026-12-04T00:00:00.000Z'))
    expect(single.map((job) => job.id)).toEqual(['titled'])
  })

  it('parses pay figures and ignores years of experience', () => {
    expect(parseSalaryAmount('5 years of experience')).toBeNull()
    expect(parseSalaryAmount('₹12,00,000 a year')).toBe(1200000)
    expect(parseSalaryAmount('50k salary')).toBe(50000)
    expect(parseSalaryAmount('2 lakh per month')).toBe(2400000)
  })

  it('builds an Adzuna URL with salary, date, and job type', () => {
    const url = new URL(
      buildAdzunaUrl(
        filters({
          salaryMin: 600000,
          salaryMax: 1200000,
          postedWithin: '14',
          jobType: 'full_time',
          experience: 'senior',
          location: 'Mumbai',
        }),
        env
      )
    )

    expect(url.pathname).toBe('/v1/api/jobs/in/search/1')
    expect(url.searchParams.get('what')).toBe('product designer senior')
    expect(url.searchParams.get('where')).toBe('Mumbai')
    expect(url.searchParams.get('salary_min')).toBe('600000')
    expect(url.searchParams.get('salary_max')).toBe('1200000')
    expect(url.searchParams.get('max_days_old')).toBe('14')
    expect(url.searchParams.get('full_time')).toBe('1')
    expect(url.searchParams.get('app_key')).toBe('secret-key')
  })

  it('builds a Jobicy URL with geo and level', () => {
    const url = new URL(buildJobicyUrl(filters({ location: 'Bengaluru', experience: 'entry' }), env))
    expect(url.searchParams.get('count')).toBe('100')
    expect(url.searchParams.get('tag')).toBeNull()
    expect(url.searchParams.get('geo')).toBe('india')
    expect(url.searchParams.get('level')).toBe('entry-level')
    expect(buildKeywordQuery(filters({ workplace: 'remote', jobType: 'internship' }))).toContain('internship')
  })

  it('rejects a country code that is not two letters', () => {
    const url = buildAdzunaUrl(filters(), { ...env, adzunaCountry: '../admin' })
    expect(url).toContain('/jobs/in/search/')
  })
})

describe('applyListingFilters', () => {
  const now = Date.parse('2026-12-04T00:00:00.000Z')

  it('keeps listings that match keywords, workplace, type, pay, and date', () => {
    const jobs = [
      listing(),
      listing({
        id: 'old',
        url: 'https://jobs.example/old',
        postedDate: '2026-10-01T00:00:00.000Z',
      }),
      listing({
        id: 'junior',
        title: 'Junior product designer',
        url: 'https://jobs.example/junior',
      }),
      listing({
        id: 'office',
        title: 'Product designer',
        workplace: 'onsite',
        url: 'https://jobs.example/office',
        description: 'On-site product design in Bengaluru.',
      }),
      listing({
        id: 'pay',
        salaryAmount: 100000,
        url: 'https://jobs.example/pay',
      }),
      listing({
        id: 'contract',
        jobType: 'Contract',
        url: 'https://jobs.example/contract',
      }),
    ]

    const matched = applyListingFilters(
      jobs,
      filters({
        workplace: 'remote',
        experience: 'senior',
        salaryMin: 500000,
        postedWithin: '14',
        jobType: 'full_time',
      }),
      now
    )

    expect(matched.map((job) => job.id)).toEqual(['1'])
  })

  it('keeps an unknown salary and drops a contradictory seniority', () => {
    const matched = applyListingFilters(
      [
        listing({ id: 'unknown', salaryAmount: null, title: 'Product designer' }),
        listing({ id: 'low', salaryAmount: 10000, url: 'https://jobs.example/low' }),
        listing({ id: 'lead', title: 'Lead product designer', url: 'https://jobs.example/lead' }),
      ],
      filters({ experience: 'entry', salaryMin: 20000 }),
      now
    )

    expect(matched.map((job) => job.id)).toEqual(['unknown'])
  })

  it('does not treat a broad remote location as a city match', () => {
    const matched = applyListingFilters(
      [listing({ location: 'Anywhere' })],
      filters({ location: 'Mumbai', workplace: 'onsite' }),
      now
    )
    expect(matched).toHaveLength(0)
  })

  it('keeps Jobicy APAC roles when the search is in India', () => {
    const matched = applyListingFilters(
      [
        listing({
          id: 'apac',
          title: 'Customer support associate',
          location: 'APAC',
          workplace: 'remote',
        }),
        listing({
          id: 'usa',
          title: 'Customer support associate',
          location: 'USA',
          workplace: 'remote',
        }),
      ],
      filters({ query: 'customer support', location: 'India' }),
      now
    )
    expect(matched.map((job) => job.id)).toEqual(['apac'])
  })

  it('keeps India-wide roles when the search city is in India', () => {
    const matched = applyListingFilters(
      [
        listing({ id: 'india', title: 'Data entry executive', location: 'India', workplace: 'onsite' }),
        listing({ id: 'us', title: 'Data entry executive', location: 'New York', workplace: 'onsite' }),
      ],
      filters({ query: 'data entry', location: 'Bhubaneswar' }),
      now
    )
    expect(matched.map((job) => job.id)).toEqual(['india'])
  })

  it('lists non-senior India-relevant roles before senior titles', () => {
    const matched = applyListingFilters(
      [
        listing({
          id: 'senior',
          title: 'Senior Cloud Engineer',
          location: 'APAC',
          postedDate: '2026-12-03T00:00:00.000Z',
        }),
        listing({
          id: 'intern',
          title: 'Cloud Engineer Intern',
          location: 'APAC',
          postedDate: '2026-12-01T00:00:00.000Z',
          url: 'https://jobs.example/intern',
        }),
      ],
      filters({ query: 'cloud engineer', location: 'India' }),
      now
    )
    expect(sortListings(matched, filters({ query: 'cloud engineer', location: 'India' })).map((job) => job.id)).toEqual([
      'intern',
      'senior',
    ])
  })

  it('drops distant senior remote roles for India entry searches', () => {
    const matched = applyListingFilters(
      [
        listing({
          id: 'vp',
          title: 'Vice President of Commercialization',
          location: 'United States',
          workplace: 'remote',
        }),
        listing({
          id: 'support',
          title: 'Customer support associate',
          location: 'India',
          workplace: 'remote',
        }),
      ],
      filters({ query: 'customer support', location: 'India', experience: 'any' }),
      now
    )
    expect(matched.map((job) => job.id)).toEqual(['support'])
  })
})

describe('listing text cleanup and youth filters', () => {
  it('strips markdown markers from scraped descriptions', () => {
    expect(cleanListingText('## Senior role\n\n- Apply now\n\n[link](https://x.test)')).toBe(
      'Senior role Apply now link'
    )
    // mid-sentence dashes are kept; only list leaders after newlines are stripped
    expect(cleanListingText('<p>## Hello</p> **world** [...]')).toBe('Hello world')
    expect(stripHtml('<b>Hi</b> &amp; bye')).toBe('Hi & bye')
  })

  it('rejects guides, roundups, and video pages', () => {
    expect(
      looksLikeJobListing({
        title: 'Top 10 internships guide',
        url: 'https://blog.example.com/guides/internships',
        description: 'A roundup of roles',
      })
    ).toBe(false)
    expect(
      looksLikeJobListing({
        title: 'How to get hired',
        url: 'https://www.youtube.com/watch?v=abc',
        description: 'Video tips',
      })
    ).toBe(false)
    expect(
      looksLikeJobListing({
        title: 'Design Intern',
        url: 'https://jobs.example.com/design-intern',
        description: 'Join our product team',
      })
    ).toBe(true)
  })

  it('drops senior roles for a 16-year-old even when experience is any', () => {
    expect(
      shouldDropForYouthOrInternship(
        { title: 'Senior Software Engineer', description: 'Lead a team.' },
        { age: 16, kind: 'job', experience: 'any' },
      ),
    ).toBe(true)
  })

  it('drops 5+ year gated roles for early-career adults', () => {
    expect(
      shouldDropForYouthOrInternship(
        {
          title: 'Full Stack Developer .NET + Angular',
          description: 'Requires 7 to 8 yrs experience in Bengaluru.',
        },
        { age: 23, kind: 'job', experience: 'any' },
      ),
    ).toBe(true)
    expect(
      shouldDropForYouthOrInternship(
        { title: 'Junior Frontend Engineer', description: '0–2 years welcome.' },
        { age: 23, kind: 'job', experience: 'any' },
      ),
    ).toBe(false)
  })

  it('drops senior and multi-year roles for under-18 and internship searches', () => {
    expect(
      shouldDropForYouthOrInternship(
        { title: 'Senior Data Analyst', description: 'Lead analytics' },
        { age: 16, kind: 'internship' }
      )
    ).toBe(true)
    expect(
      shouldDropForYouthOrInternship(
        { title: 'Lead Data Analyst (6–10 yrs)', description: 'Requires 6 years' },
        { age: 16, kind: 'job', experience: 'entry' }
      )
    ).toBe(true)
    expect(
      shouldDropForYouthOrInternship(
        { title: 'Design Intern', description: 'Entry level' },
        { age: 16, kind: 'internship' }
      )
    ).toBe(false)
  })

  it('drops degree-required and year-long roles for under-18 profiles', () => {
    expect(
      shouldDropForYouthOrInternship(
        {
          title: 'Software Engineering Intern',
          description: 'Must be a university student pursuing a bachelor degree. Final-year preferred.',
        },
        { age: 16, kind: 'internship' }
      )
    ).toBe(true)
    expect(
      shouldDropForYouthOrInternship(
        {
          title: 'Design Intern',
          description: 'Year-long full-time internship for undergraduates.',
        },
        { age: 16, kind: 'internship' }
      )
    ).toBe(true)
    expect(
      shouldDropForYouthOrInternship(
        {
          title: 'Holiday work attachment',
          description: '2–4 week school holiday work shadowing for secondary students.',
        },
        { age: 16, kind: 'internship' }
      )
    ).toBe(false)
  })

  it('scores short school-friendly listings above degree/year-long ones', () => {
    expect(
      listingLooksUnder18Blocked('Bachelor degree required. Final-year university students only.')
    ).toBe(true)
    expect(listingLooksUnder18Friendly('2 week work shadowing for JC students in June')).toBe(true)
    expect(under18ListingScore('2–6 week school holiday work attachment')).toBeGreaterThan(
      under18ListingScore('12-month undergraduate internship, degree preferred')
    )
  })
})

describe('assembleJobPage', () => {
  it('pages a keyless result set locally', () => {
    const jobs = Array.from({ length: 15 }, (_, index) =>
      listing({
        id: String(index),
        url: `https://jobs.example/${index}`,
        postedDate: new Date(Date.parse('2026-12-01T00:00:00.000Z') - index * 86400000).toISOString(),
      })
    )

    const first = assembleJobPage(jobs, filters(), { adzunaPaged: false, adzunaPageFull: false })
    const second = assembleJobPage(jobs, filters({ page: 2 }), { adzunaPaged: false, adzunaPageFull: false })

    expect(first.jobs).toHaveLength(12)
    expect(first.hasMore).toBe(true)
    expect(second.jobs).toHaveLength(3)
    expect(second.hasMore).toBe(false)
    expect(first.jobs[0].id).toBe('0')
  })

  it('pages merged adzuna results locally by page offset', () => {
    const jobs = Array.from({ length: 20 }, (_, index) =>
      listing({
        id: String(index),
        url: `https://adzuna.example/${index}`,
        source: 'adzuna',
      })
    )

    const first = assembleJobPage(jobs, filters({ page: 1 }), { adzunaPaged: true, adzunaPageFull: true })
    const second = assembleJobPage(jobs, filters({ page: 2 }), { adzunaPaged: true, adzunaPageFull: true })

    expect(first.jobs).toHaveLength(12)
    expect(first.jobs[0].id).toBe('0')
    expect(second.jobs).toHaveLength(8)
    expect(second.jobs[0].id).toBe('12')
    expect(second.hasMore).toBe(false)
  })
})
