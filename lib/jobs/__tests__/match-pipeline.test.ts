import { beforeEach, describe, expect, it } from 'vitest'
import { isAggregatorLanding } from '../listing-extract'
import { isDedicatedJobPostingUrl, isSearchIndexUrl } from '../listing-text'
import { runMatchPipeline } from '../match-pipeline'
import { clearUrlValidationCache } from '../url-validate'
import {
  SG_DS_JOB_PIPELINE_FIXTURES,
  SG_PIPELINE_SERP_URLS,
  SG_SWE_INTERNSHIP_PIPELINE_FIXTURES,
  SG_SWE_JOB_PIPELINE_FIXTURES,
} from './fixtures/sg-swe-listings'

const CSIT_UUID = '9c892188-178d-466d-aa7c-3476253bf42c'
const CSIT_IT_UUID = '2b5aacac-69ac-4984-8d7f-f716dde8299e'
const SQUAREPOINT =
  'https://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&token=8119061'

function jsonResponse(url: string, body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response
}

function htmlResponse(url: string, body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: { get: () => 'text/html' },
    text: async () => body,
    json: async () => ({}),
  } as unknown as Response
}

const fixtureFetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input)
  if (/linkedin\.com\/jobs\/view\//i.test(url)) {
    return htmlResponse(url, 'Sign in to continue', 403)
  }
  if (/api\.lever\.co\/v0\/postings\/csit\//i.test(url)) {
    if (url.includes(CSIT_IT_UUID)) {
      return jsonResponse(url, {
        text: 'Software Engineer Intern (IT Applications)',
        hostedUrl: `https://jobs.lever.co/csit/${CSIT_IT_UUID}`,
        createdAt: Date.parse('2022-01-27T04:22:24.961Z'),
      })
    }
    return jsonResponse(url, {
      text: 'Software Engineer Intern (Corporate Systems)',
      hostedUrl: `https://jobs.lever.co/csit/${CSIT_UUID}`,
      createdAt: Date.parse('2026-08-13T13:18:35.183Z'),
    })
  }
  if (/boards-api\.greenhouse\.io/i.test(url)) {
    const updated = /8119061/.test(url) ? '2026-11-20T10:00:00-05:00' : '2026-12-10T08:00:00.000Z'
    return jsonResponse(url, { updated_at: updated, title: 'Role' })
  }
  if (init?.method === 'HEAD') {
    return htmlResponse(url, '')
  }
  return htmlResponse(
    url,
    `<html><body>
      <h1>Open role</h1>
      <p>Build software in Singapore. Apply now for this job posting.</p>
      <script type="application/ld+json">{"@type":"JobPosting","title":"Open role","datePosted":"2026-11-15","description":"Build software in Singapore."}</script>
    </body></html>`
  )
}) as unknown as typeof fetch

function companies(matches: Array<{ company?: string }>): string[] {
  return matches.map((item) => item.company || '')
}

function expectNoSerp(matches: Array<{ url: string; title: string }>) {
  for (const match of matches) {
    expect(SG_PIPELINE_SERP_URLS).not.toContain(match.url)
    expect(isSearchIndexUrl(match.url)).toBe(false)
    expect(isAggregatorLanding(match.url, match.title)).toBe(false)
  }
}

describe('SG jobs fixture pipeline', () => {
  beforeEach(() => {
    clearUrlValidationCache()
  })

  it('treats LinkedIn /jobs/view/ as a real posting even when the title looks like a SERP', () => {
    const url = 'https://www.linkedin.com/jobs/view/data-scientist-at-grab-4022002001'
    expect(isDedicatedJobPostingUrl(url)).toBe(true)
    expect(isSearchIndexUrl(url)).toBe(false)
    expect(
      isAggregatorLanding(url, 'Data Scientist Jobs in Singapore', 'Build models in Singapore.', 'Grab')
    ).toBe(false)
    expect(isSearchIndexUrl('https://www.linkedin.com/jobs/search/?keywords=data')).toBe(true)
    expect(
      isAggregatorLanding(
        'https://sg.jobstreet.com/software-engineer-jobs',
        'Software Engineer Full Time Jobs in Singapore - Dec 2026',
        'Dump of several jobs',
        'Dec 2026'
      )
    ).toBe(true)
  })

  it('keeps ≥6 SG software engineering Jobs cards, Grab/HCLTech/TELUS, and rejects SERPs', async () => {
    const { matches, fates } = await runMatchPipeline({
      candidates: SG_SWE_JOB_PIPELINE_FIXTURES,
      poll: {
        kind: 'job',
        field: 'software engineering',
        location: 'Singapore',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      age: 22,
      fetchImpl: fixtureFetch,
      aiCompanies: ['Grab'],
      label: 'sg-swe-jobs',
    })

    console.info('[sg-swe-jobs] fates', fates)
    expect(matches.length).toBeGreaterThanOrEqual(8)
    expect(companies(matches)).toEqual(expect.arrayContaining(['Grab', 'HCLTech', 'TELUS Digital']))
    expectNoSerp(matches)
    expect(fates.some((row) => /jobstreet\.com\/software-engineer-jobs/.test(row.url) && /filter:/.test(row.reason))).toBe(
      true
    )
    expect(
      fates.some(
        (row) =>
          /linkedin\.com\/jobs\/view\/software-engineer-at-grab/.test(row.url) && /^kept/.test(row.reason)
      )
    ).toBe(true)
    expect(matches.some((item) => item.datePosted)).toBe(true)
  })

  it('keeps ≥6 SG data science Jobs cards, Grab/HCLTech/TELUS, and rejects SERPs', async () => {
    const { matches, fates } = await runMatchPipeline({
      candidates: SG_DS_JOB_PIPELINE_FIXTURES,
      poll: {
        kind: 'job',
        field: 'data science',
        location: 'Singapore',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      age: 22,
      fetchImpl: fixtureFetch,
      aiCompanies: ['Manulife', 'Tencent', 'DBS', 'Yipitdata'],
      label: 'sg-ds-jobs',
    })

    console.info('[sg-ds-jobs] fates', fates)
    expect(matches.length).toBeGreaterThanOrEqual(6)
    expect(companies(matches)).toEqual(
      expect.arrayContaining(['Grab', 'HCLTech', 'TELUS Digital AI Data Solutions'])
    )
    expectNoSerp(matches)
    expect(fates.some((row) => /jobstreet\.com\/data-scientist-jobs/.test(row.url) && /filter:/.test(row.reason))).toBe(
      true
    )
    expect(matches.some((item) => /linkedin\.com\/jobs\/view\//.test(item.url))).toBe(true)
    expect(matches.some((item) => item.datePosted)).toBe(true)
  })

  it('keeps ≥6 SG software engineering Internship cards, CSIT, and rejects SERPs', async () => {
    const { matches, fates } = await runMatchPipeline({
      candidates: SG_SWE_INTERNSHIP_PIPELINE_FIXTURES,
      poll: {
        kind: 'internship',
        field: 'software engineering',
        location: 'Singapore',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      age: 22,
      fetchImpl: fixtureFetch,
      aiCompanies: ['Shopee', 'GovTech', 'DBS'],
      label: 'sg-swe-interns',
    })

    console.info('[sg-swe-interns] fates', fates)
    expect(matches.length).toBeGreaterThanOrEqual(6)
    expect(companies(matches).some((name) => /csit/i.test(name))).toBe(true)
    expectNoSerp(matches)
    expect(
      fates.some(
        (row) => /jobstreet\.com\/software-engineer-internship-jobs/.test(row.url) && /filter:/.test(row.reason)
      )
    ).toBe(true)
    const squarepoint = matches.find((item) => /squarepoint|8119061/.test(`${item.company} ${item.url}`))
    expect(squarepoint?.datePosted).toMatch(/^2026-11-20/)
    const csitCorporate = matches.find((item) => item.url.includes(CSIT_UUID))
    expect(csitCorporate?.datePosted).toMatch(/^2026-08-13/)
    const csitIt = matches.find((item) => item.url.includes(CSIT_IT_UUID))
    // Evergreen Lever createdAt (2022) must not surface as a Posted date.
    expect(csitIt?.datePosted).toBeFalsy()
  })
})

