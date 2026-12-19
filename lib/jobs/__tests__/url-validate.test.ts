import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearUrlValidationCache, validateListingUrl, validateListingUrls } from '../url-validate'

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
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? init.contentType || 'text/html' : null) },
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
    expect(kept).toHaveLength(0)
  })

  it('drops a soft 404 that still returns 200', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'HEAD') {
        return response({ status: 200, url: 'https://careers.example.com/jobs/filled' })
      }
      return response({
        status: 200,
        url: 'https://careers.example.com/jobs/filled',
        body: '<html><body>This job has been filled. The listing is no longer available.</body></html>',
      })
    }) as unknown as typeof fetch

    const result = await validateListingUrl('https://careers.example.com/jobs/filled', { fetchImpl })
    expect(result.status).toBe('dead')
    expect(result.reason).toBe('soft-404')
  })

  it('keeps a 403 listing and marks it unverified', async () => {
    const fetchImpl = vi.fn(async () =>
      response({ status: 403, url: 'https://blocked.example.com/jobs/1' })
    ) as unknown as typeof fetch

    const kept = await validateListingUrls(
      [{ url: 'https://blocked.example.com/jobs/1' }],
      { fetchImpl }
    )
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
        body: '<html><head><link rel="canonical" href="https://boards.greenhouse.io/acme/jobs/99" /></head><body>Data analyst internship. You will support reporting.</body></html>',
      })
    }) as unknown as typeof fetch

    const result = await validateListingUrl(
      'https://tracker.example.com/out?u=https://boards.greenhouse.io/acme/jobs/99',
      { fetchImpl }
    )
    expect(result.status).toBe('ok')
    expect(result.url).toBe('https://boards.greenhouse.io/acme/jobs/99')
  })
})
