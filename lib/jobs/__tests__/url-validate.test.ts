import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearUrlValidationCache,
  pageLooksDead,
  pageLooksLikeBlogOrArticle,
  validateListingUrl,
  validateListingUrls,
} from '../url-validate'

function response(init: {
  status: number
  url?: string
  body?: string
  contentType?: string
}): Response {
  return {
    ok: init.status >= 200 && init.status < 300,
    status: init.status,
    url: init.url || '',
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? init.contentType || 'text/html' : null),
    },
    body: {},
    bodyUsed: false,
    text: async () => init.body || '',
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
})
