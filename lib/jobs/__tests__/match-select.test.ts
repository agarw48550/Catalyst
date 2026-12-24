import { describe, expect, it } from 'vitest'
import { explainCandidateFates, mergeSparseMatches } from '../match-select'
import { normalizeUrl, type JobMatchItem } from '../match-schema'
import { filterCandidatesWithStats } from '../aggregate'
import type { JobCandidate } from '../aggregate'
import { formatPostedAgo, extractPostedDateFromHtml } from '../listing-extract'
import { clearUrlValidationCache, validateListingUrls } from '../url-validate'

function match(partial: Partial<JobMatchItem> & { url: string; title: string }): JobMatchItem {
  return {
    company: partial.company || 'Acme',
    location: partial.location || 'Singapore',
    jobType: partial.jobType || 'full_time',
    source: partial.source || 'web',
    details: partial.details || 'Build models in Singapore.',
    whySuggested: partial.whySuggested || 'Matches your search.',
    steps: partial.steps || ['Open the listing link.'],
    ...partial,
  }
}

describe('mergeSparseMatches', () => {
  it('pads a 3-card AI set with heuristic cards up to 6+', () => {
    const ai = [
      match({ url: 'https://jobs.example/manulife', title: 'Data Scientist', company: 'Manulife' }),
      match({ url: 'https://jobs.example/tencent', title: 'Data Scientist', company: 'Tencent' }),
      match({ url: 'https://jobs.example/dbs', title: 'Data Scientist', company: 'DBS' }),
    ]
    const heuristic = [
      ...ai,
      match({ url: 'https://jobs.example/grab', title: 'Data Scientist', company: 'Grab' }),
      match({ url: 'https://jobs.example/hcl', title: 'Data Scientist', company: 'HCLTech' }),
      match({ url: 'https://jobs.example/telus', title: 'Data Scientist', company: 'TELUS' }),
      match({ url: 'https://jobs.example/ocbc', title: 'Data Analyst', company: 'OCBC' }),
    ]
    const merged = mergeSparseMatches(ai, heuristic)
    expect(merged.length).toBeGreaterThanOrEqual(6)
    expect(merged.map((item) => item.company)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'TELUS', 'Manulife', 'Tencent', 'DBS'])
    )
  })

  it('swaps Yipitdata/SIX for Grab/HCLTech even when AI already returned 6', () => {
    const ai = [
      match({ url: 'https://jobs.example/manulife', title: 'Data Scientist', company: 'Manulife' }),
      match({ url: 'https://jobs.example/tencent', title: 'Data Scientist', company: 'Tencent' }),
      match({ url: 'https://jobs.example/dbs', title: 'Data Scientist', company: 'DBS' }),
      match({ url: 'https://jobs.example/yipit', title: 'Data Scientist', company: 'Yipitdata' }),
      match({ url: 'https://jobs.example/six', title: 'Data Scientist', company: 'SIX' }),
      match({ url: 'https://jobs.example/ocbc', title: 'Data Analyst', company: 'OCBC' }),
    ]
    const heuristic = [
      ...ai,
      match({
        url: 'https://jobs.lever.co/grab/ds-1',
        title: 'Data Scientist',
        company: 'Grab',
      }),
      match({
        url: 'https://jobs.lever.co/hcltech/ds-1',
        title: 'Data Scientist',
        company: 'HCLTech',
      }),
    ]
    const merged = mergeSparseMatches(ai, heuristic)
    expect(merged.map((item) => item.company)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'Manulife', 'Tencent', 'DBS'])
    )
    expect(merged.map((item) => item.company)).not.toContain('Yipitdata')
    expect(merged.map((item) => item.company)).not.toContain('SIX')
  })

  it('keeps Grab in a full DS set by swapping a mid-priority peer', () => {
    const ai = [
      match({ url: 'https://jobs.example/manulife', title: 'Data Scientist', company: 'Manulife' }),
      match({ url: 'https://jobs.example/tencent', title: 'Data Scientist', company: 'Tencent' }),
      match({ url: 'https://jobs.example/dbs', title: 'Data Scientist', company: 'DBS' }),
      match({ url: 'https://jobs.example/ocbc', title: 'Data Scientist', company: 'OCBC' }),
      match({ url: 'https://jobs.example/uob', title: 'Data Scientist', company: 'UOB' }),
      match({ url: 'https://jobs.example/sea', title: 'Data Scientist', company: 'Sea' }),
      match({ url: 'https://jobs.example/shopee', title: 'Data Scientist', company: 'Shopee' }),
      match({ url: 'https://jobs.example/stripe', title: 'Data Scientist', company: 'Stripe' }),
    ]
    const heuristic = [
      ...ai,
      match({
        url: 'https://jobs.lever.co/grab/ds-keep',
        title: 'Data Scientist',
        company: 'Grab',
      }),
    ]
    const merged = mergeSparseMatches(ai, heuristic, { target: 8, cap: 10 })
    expect(merged.map((item) => item.company)).toContain('Grab')
  })
})

describe('data science candidate volume', () => {
  const poll = {
    kind: 'job' as const,
    field: 'data science',
    location: 'Singapore',
    workplace: 'any' as const,
    skills: '',
    language: 'en' as const,
  }

  const thirteen: JobCandidate[] = [
    {
      title: 'Data Scientist',
      company: 'Manulife',
      location: 'Singapore',
      description: 'Build risk models in Singapore.',
      url: 'https://jobs.lever.co/manulife/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'Tencent',
      location: 'Singapore',
      description: 'Ads ranking models in Singapore.',
      url: 'https://careers.tencent.com/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'DBS',
      location: 'Singapore',
      description: 'Banking analytics in Singapore.',
      url: 'https://www.mycareersfuture.gov.sg/job/dbs-ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'Grab',
      location: 'Singapore',
      description: 'Marketplace forecasting at Grab Singapore.',
      url: 'https://jobs.lever.co/grab/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'HCLTech',
      location: 'Singapore',
      description: 'Enterprise ML for retail clients in Singapore.',
      url: 'https://jobs.lever.co/hcltech/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'TELUS Digital AI Data Solutions',
      location: 'Singapore',
      description: 'Applied ML for customer care in Singapore.',
      url: 'https://jobs.lever.co/telus/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Machine Learning Engineer',
      company: 'Sea',
      location: 'Singapore',
      description: 'Train ranking models in Singapore.',
      url: 'https://boards.greenhouse.io/sea/jobs/ml-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Analyst',
      company: 'OCBC',
      location: 'Singapore',
      description: 'Analytics for consumer banking.',
      url: 'https://www.mycareersfuture.gov.sg/job/ocbc-da-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Applied Scientist',
      company: 'Shopee',
      location: 'Singapore',
      description: 'Search relevance science in Singapore.',
      url: 'https://careers.shopee.sg/jobs/as-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'MLOps Engineer',
      company: 'ByteDance',
      location: 'Singapore',
      description: 'Productionize ML pipelines in Singapore.',
      url: 'https://jobs.lever.co/bytedance/mlops-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'GovTech',
      location: 'Singapore',
      description: 'Public-sector data science in Singapore.',
      url: 'https://boards.greenhouse.io/govtech/jobs/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'Ninja Van',
      location: 'Singapore',
      description: 'Logistics forecasting in Singapore.',
      url: 'https://boards.greenhouse.io/ninjavan/jobs/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
    {
      title: 'Data Scientist',
      company: 'Carousell',
      location: 'Singapore',
      description: 'Trust and safety models in Singapore.',
      url: 'https://jobs.lever.co/carousell/ds-1',
      jobType: 'full_time',
      source: 'web',
    },
  ]

  it('keeps Grab, HCLTech, and TELUS instead of title/location dropping them', () => {
    expect(thirteen).toHaveLength(13)
    const { kept, stats } = filterCandidatesWithStats(thirteen, poll, 22, 'ds-volume')
    const dropLog = stats.drops.map((drop) => `${drop.reason}:${drop.company}:${drop.title}`)
    // Log every drop reason for the 13-candidate set before shipping.
    // eslint-disable-next-line no-console
    console.info('[ds-volume] drops', dropLog)
    expect(kept.length).toBeGreaterThanOrEqual(6)
    const companies = kept.map((item) => item.company)
    expect(companies).toEqual(expect.arrayContaining(['Grab', 'HCLTech', 'TELUS Digital AI Data Solutions']))
    const fates = explainCandidateFates(
      thirteen,
      kept.slice(0, 3).map((item) => match({ url: item.url, title: item.title, company: item.company })),
      {
        heuristicUrls: new Set(kept.map((item) => normalizeUrl(item.url))),
        aiUrls: new Set(kept.slice(0, 3).map((item) => normalizeUrl(item.url))),
      }
    )
    const omitted = fates.filter((row) => row.reason === 'ai-omitted')
    expect(omitted.map((row) => row.company)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'TELUS Digital AI Data Solutions'])
    )
    const repaired = mergeSparseMatches(
      kept.slice(0, 3).map((item) => match({ url: item.url, title: item.title, company: item.company })),
      kept.map((item) => match({ url: item.url, title: item.title, company: item.company }))
    )
    expect(repaired.length).toBeGreaterThanOrEqual(6)
    expect(repaired.map((item) => item.company)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'TELUS Digital AI Data Solutions'])
    )
  })
})

describe('greenhouse posted date → Posted label', () => {
  it('renders Posted from a greenhouse job updated_at through validate + formatPostedAgo', async () => {
    clearUrlValidationCache()
    const html = `<html><body>
      <script>window.__GR = {"updated_at":"2026-12-15T08:00:00.000Z","title":"Software Engineer"}</script>
      <h1>Software Engineer</h1>
      <p>Build products at Acme in Singapore. Apply now.</p>
    </body></html>`
    expect(extractPostedDateFromHtml(html)).toMatch(/^2026-12-15/)

    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return {
          ok: true,
          status: 200,
          url: 'https://boards.greenhouse.io/acme/jobs/99',
          headers: { get: () => 'text/html' },
          text: async () => '',
        } as unknown as Response
      }
      return {
        ok: true,
        status: 200,
        url: 'https://boards.greenhouse.io/acme/jobs/99',
        headers: { get: () => 'text/html' },
        text: async () => html,
      } as unknown as Response
    }) as unknown as typeof fetch

    const kept = await validateListingUrls(
      [
        {
          url: 'https://boards.greenhouse.io/acme/jobs/99',
          title: 'Software Engineer',
          company: 'Acme',
        },
      ],
      { fetchImpl, lookupFn: async () => ['203.0.113.10'] }
    )
    expect(kept).toHaveLength(1)
    expect(kept[0].datePosted).toMatch(/^2026-12-15/)
    expect(
      formatPostedAgo({
        datePosted: kept[0].datePosted,
        now: Date.parse('2026-12-19T08:00:00.000Z'),
      })
    ).toMatch(/^Posted /)
  })
})
