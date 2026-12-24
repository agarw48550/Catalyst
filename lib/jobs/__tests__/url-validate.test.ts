import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  clearUrlValidationCache,
  pageLooksDead,
  pageLooksLikeBlogOrArticle,
  parseGreenhouseJobUrl,
  parseLeverPostingUrl,
  validateListingUrl as validateListingUrlRaw,
  validateListingUrls as validateListingUrlsRaw,
} from '../url-validate'
import { formatPostedAgo } from '../listing-extract'

/** Fixture hosts must not hit real/sinkhole DNS during unit tests. */
const testLookup = async () => ['203.0.113.10']

function validateListingUrl(
  url: string,
  options: Parameters<typeof validateListingUrlRaw>[1] = {},
) {
  return validateListingUrlRaw(url, { lookupFn: testLookup, ...options })
}

function validateListingUrls<T extends { url: string; company?: string; title?: string; datePosted?: string }>(
  items: T[],
  options: Parameters<typeof validateListingUrlsRaw<T>>[1] = {},
) {
  return validateListingUrlsRaw(items, { lookupFn: testLookup, ...options })
}

function response(init: {
  status: number
  url?: string
  body?: string
  contentType?: string
}): Response {
  const body = init.body || ''
  return {
    ok: init.status >= 200 && init.status < 300,
    status: init.status,
    url: init.url || '',
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? init.contentType || 'text/html' : null),
    },
    body: {},
    bodyUsed: false,
    text: async () => body,
    json: async () => JSON.parse(body || '{}'),
  } as unknown as Response
}

describe('listing URL validation', () => {
  beforeEach(() => {
    clearUrlValidationCache()
  })

  it('drops a known-dead listing URL that returns 404', async () => {
    const fetchImpl = vi.fn(async () =>
      response({ status: 404, url: 'https://jobs.example.com/roles/dead-blocktech-role', body: 'Not Found' })
    ) as unknown as typeof fetch

    const result = await validateListingUrl('https://jobs.example.com/roles/dead-blocktech-role', {
      fetchImpl,
    })
    expect(result.status).toBe('dead')

    const kept = await validateListingUrls(
      [{ url: 'https://jobs.example.com/roles/dead-blocktech-role', title: 'Analyst' }],
      { fetchImpl }
    )
    // Soft floor keeps unverified leftovers only when all die; 404s stay dropped if others exist.
    expect(kept.every((row) => row.url !== 'https://jobs.example.com/roles/dead-blocktech-role' || row.linkUnverified)).toBe(
      true
    )
  })

  it('drops Applications closed / Expired soft-dead pages', async () => {
    expect(
      pageLooksDead(
        '<html><body><h1>Software Engineering Internship 2027</h1><p>Applications closed: 06/11/2026</p></body></html>'
      )
    ).toBe(true)
    expect(pageLooksDead('<html><body><p>This listing is Expired and no longer open.</p></body></html>')).toBe(true)
  })

  it('does not kill live ATS pages because a related-jobs rail says Posted 8 months ago', () => {
    const html = `<html><body>
      <script type="application/ld+json">{"@type":"JobPosting","title":"Data Scientist","datePosted":"2026-11-01","description":"Build models at Grab."}</script>
      <h1>Data Scientist</h1>
      <p>Build forecasting models for Grab in Singapore.</p>
      <aside>Similar jobs Software Engineer Posted 8 months ago Backend Engineer Posted 1 year ago</aside>
    </body></html>`
    expect(pageLooksDead(html)).toBe(false)
  })

  it('rejects blog or article pages without JobPosting schema', () => {
    const html =
      '<html><body><article><p>5 min read</p><p>Written by Alex</p><p>Meta software engineering internship tips</p></article></body></html>'
    expect(pageLooksLikeBlogOrArticle(html, 'https://www.thenewviews.com/meta-software-engineering-internship')).toBe(
      true
    )
  })

  it('keeps a 403 listing and marks it unverified', async () => {
    const fetchImpl = vi.fn(async () =>
      response({ status: 403, url: 'https://blocked.example.com/jobs/1' })
    ) as unknown as typeof fetch

    const kept = await validateListingUrls([{ url: 'https://blocked.example.com/jobs/1' }], { fetchImpl })
    expect(kept).toHaveLength(1)
    expect(kept[0].linkUnverified).toBe(true)
  })

  it('keeps a Fivetran job id when the page canonical is bare /careers/job', async () => {
    const deep = 'https://www.fivetran.com/careers/job?gh_jid=7798462003'
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return response({ status: 200, url: deep })
      }
      return response({
        status: 200,
        url: deep,
        body: '<html><head><link rel="canonical" href="https://www.fivetran.com/careers/job" /></head><body>Software Engineer. Apply now.</body></html>',
      })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(deep, { fetchImpl })
    expect(result.status).toBe('ok')
    expect(result.url).toContain('gh_jid=7798462003')
  })

  it('cleans scraped Back/company blurbs when merging validated listings', async () => {
    const fetchImpl = vi.fn(async () =>
      response({
        status: 200,
        url: 'https://job-boards.greenhouse.io/zscaler/jobs/1',
        body: '<html><head><meta property="og:site_name" content="Zscaler Back" /></head><body>Engineer. Apply now.</body></html>',
      })
    ) as unknown as typeof fetch

    const kept = await validateListingUrls(
      [{ url: 'https://job-boards.greenhouse.io/zscaler/jobs/1', company: 'Zscaler', title: 'Engineer' }],
      { fetchImpl }
    )
    expect(kept[0]?.company).toBe('Zscaler')
  })

  it('prefers the canonical posting URL over a tracking URL', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return response({
          status: 200,
          url: 'https://tracker.example.com/out?u=https://boards.greenhouse.io/acme/jobs/99',
        })
      }
      return response({
        status: 200,
        url: 'https://tracker.example.com/out?u=https://boards.greenhouse.io/acme/jobs/99',
        body: '<html><head><link rel="canonical" href="https://boards.greenhouse.io/acme/jobs/99" /></head><body>Data analyst internship. Apply now. You will support reporting.</body></html>',
      })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(
      'https://tracker.example.com/out?u=https://boards.greenhouse.io/acme/jobs/99',
      { fetchImpl }
    )
    expect(result.status).toBe('ok')
    expect(result.url).toBe('https://boards.greenhouse.io/acme/jobs/99')
  })

  it('does not salvage hard-dead 404 listings when every check dies', async () => {
    const fetchImpl = vi.fn(async () => response({ status: 404, body: 'gone' })) as unknown as typeof fetch
    const kept = await validateListingUrls(
      [
        { url: 'https://a.example/1', title: 'A' },
        { url: 'https://b.example/2', title: 'B' },
      ],
      { fetchImpl, minKeep: 2 }
    )
    expect(kept).toHaveLength(0)
  })

  it('salvages timeout/unverified leftovers when nothing is proven dead', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network')
    }) as unknown as typeof fetch
    const kept = await validateListingUrls(
      [
        { url: 'https://a.example/1', title: 'A' },
        { url: 'https://b.example/2', title: 'B' },
      ],
      { fetchImpl, minKeep: 2 }
    )
    expect(kept.length).toBeGreaterThan(0)
    expect(kept.every((row) => row.linkUnverified)).toBe(true)
  })

  it('verifies Lever postings through api.lever.co JSON and wires recent createdAt', async () => {
    const postingId = '9c892188-178d-466d-aa7c-3476253bf42c'
    const hosted = `https://jobs.lever.co/csit/${postingId}`
    expect(parseLeverPostingUrl(hosted)?.postingId).toBe(postingId)

    const recentCreatedAt = Date.parse('2026-08-13T13:18:35.183Z')
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes('api.lever.co')) {
        return response({
          status: 200,
          url: String(url),
          contentType: 'application/json',
          body: JSON.stringify({
            text: 'Software Engineer Intern (Corporate Systems)',
            hostedUrl: hosted,
            createdAt: recentCreatedAt,
          }),
        })
      }
      return response({ status: 500, body: 'should not hit HTML' })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(hosted, { fetchImpl })
    expect(result.status).toBe('ok')
    expect(result.datePosted).toMatch(/^2026-08-13/)
    expect(
      formatPostedAgo({
        datePosted: result.datePosted,
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toMatch(/^Posted /)
  })

  it('does not drop a Lever posting when the API returns 404 but HTML is live', async () => {
    const postingId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    const hosted = `https://jobs.lever.co/hcltech/${postingId}`
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('api.lever.co')) {
        return response({ status: 404, url: String(url), body: 'Not Found' })
      }
      if (init?.method === 'HEAD') {
        return response({ status: 200, url: hosted })
      }
      return response({
        status: 200,
        url: hosted,
        body: '<html><body><h1>Data Scientist</h1><p>Build models at HCLTech in Singapore. Apply now.</p></body></html>',
      })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(hosted, { fetchImpl })
    expect(result.status).toBe('ok')
    const kept = await validateListingUrls([{ url: hosted, title: 'Data Scientist', company: 'HCLTech' }], {
      fetchImpl,
    })
    expect(kept).toHaveLength(1)
  })

  it('keeps a LinkedIn /jobs/view/ URL without a verify warning when bots are redirected', async () => {
    const view = 'https://www.linkedin.com/jobs/view/software-engineer-at-grab-4011001001'
    const fetchImpl = vi.fn(async () =>
      response({
        status: 200,
        url: 'https://www.linkedin.com/jobs/search/?keywords=software',
        body: '<html><body><h1>Software Engineer Jobs in Singapore</h1></body></html>',
      })
    ) as unknown as typeof fetch

    const result = await validateListingUrl(view, { fetchImpl })
    expect(result.status).toBe('unverified')
    const kept = await validateListingUrls([{ url: view, title: 'Software Engineer Jobs in Singapore', company: 'Grab' }], {
      fetchImpl,
    })
    expect(kept).toHaveLength(1)
    expect(kept[0].linkUnverified).toBe(false)
  })

  it('hides evergreen Lever createdAt (>365d) from Posted while keeping the card verified', async () => {
    const postingId = '2b5aacac-69ac-4984-8d7f-f716dde8299e'
    const hosted = `https://jobs.lever.co/csit/${postingId}`
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes('api.lever.co')) {
        return response({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            text: 'Software Engineer Intern (IT Applications)',
            hostedUrl: hosted,
            createdAt: Date.parse('2022-01-27T04:22:24.961Z'),
          }),
        })
      }
      return response({ status: 500, body: 'no html' })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(hosted, { fetchImpl })
    expect(result.status).toBe('ok')
    expect(result.datePosted).toBeUndefined()
    expect(
      formatPostedAgo({
        datePosted: '2022-01-27T04:22:24.961Z',
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toBeNull()
  })

  it('reads Squarepoint Greenhouse updated_at from boards-api when embed HTML has no date', async () => {
    const embed =
      'https://job-boards.greenhouse.io/embed/job_app?for=squarepointcapital&token=8119061'
    expect(parseGreenhouseJobUrl(embed)).toEqual({
      company: 'squarepointcapital',
      jobId: '8119061',
    })

    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('boards-api.greenhouse.io')) {
        return response({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 8119061,
            title: 'Quantitative Researcher',
            updated_at: '2026-11-20T10:00:00-05:00',
          }),
        })
      }
      if (init?.method === 'HEAD') {
        return response({ status: 200, url: embed })
      }
      return response({
        status: 200,
        url: embed,
        body: '<html><body><h1>Quantitative Researcher</h1><p>Apply now at Squarepoint.</p></body></html>',
      })
    }) as unknown as typeof fetch

    const kept = await validateListingUrls(
      [{ url: embed, title: 'Quantitative Researcher', company: 'Squarepoint Capital' }],
      { fetchImpl }
    )
    expect(kept).toHaveLength(1)
    expect(kept[0].datePosted).toMatch(/^2026-11-20/)
    expect(
      formatPostedAgo({
        datePosted: kept[0].datePosted,
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toMatch(/^Posted /)
  })

  it('keeps Squarepoint Posted when careers HTML redirects to the open-opportunities list', async () => {
    const careers =
      'https://www.squarepoint-capital.com/open-opportunities?id=6201998&gh_jid=6201998'
    expect(parseGreenhouseJobUrl(careers)).toEqual({
      company: 'squarepointcapital',
      jobId: '6201998',
    })

    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes('boards-api.greenhouse.io')) {
        return response({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 6201998,
            title: 'Intern Software Developer',
            updated_at: '2026-11-30T11:51:18-05:00',
          }),
        })
      }
      // Should not need HTML — API-first short-circuit for Squarepoint.
      return response({
        status: 200,
        url: 'https://www.squarepoint-capital.com/open-opportunities',
        body: '<html><body>Open opportunities</body></html>',
      })
    }) as unknown as typeof fetch

    const kept = await validateListingUrls(
      [{ url: careers, title: 'Intern Software Developer', company: 'Squarepoint Capital' }],
      { fetchImpl }
    )
    expect(kept).toHaveLength(1)
    expect(kept[0].datePosted).toMatch(/^2026-11-30/)
    expect(kept[0].company).toMatch(/Squarepoint/i)
    expect(
      formatPostedAgo({
        datePosted: kept[0].datePosted,
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toMatch(/^Posted /)
  })

  it('drops an InternSG page whose closed badge splits the phrase across tags', () => {
    const html = readFileSync(resolve(__dirname, 'fixtures/internsg-closed.html'), 'utf8')
    expect(html).toMatch(/This position is <strong>already closed<\/strong>/)
    expect(html).not.toMatch(/This position is already closed/)
    expect(pageLooksDead(html)).toBe(true)
  })

  it('still sees an InternSG closed badge that sits after the first 80KB of HTML', async () => {
    const fixture = readFileSync(resolve(__dirname, 'fixtures/internsg-closed.html'), 'utf8')
    const padded = `${'<!-- internsg head css -->'.repeat(4000)}${fixture}`
    expect(padded.length).toBeGreaterThan(80_000)
    expect(padded.slice(0, 80_000)).not.toMatch(/already closed/)
    expect(pageLooksDead(padded)).toBe(true)

    const fetchImpl = vi.fn(async () =>
      response({
        status: 200,
        url: 'https://www.internsg.com/job/bellman-foundry-software-engineer-intern/',
        body: padded,
      })
    ) as unknown as typeof fetch

    const result = await validateListingUrl(
      'https://www.internsg.com/job/bellman-foundry-software-engineer-intern/',
      { fetchImpl }
    )
    expect(result.status).toBe('dead')
    expect(result.reason).toBe('soft-404')
  })
})
