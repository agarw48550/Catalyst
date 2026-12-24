import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { filterInternshalaForSearch, parseInternshalaHtml } from '../internshala'

describe('Internshala HTML parse + widen URLs', () => {
  it('parses a Coimbatore listing page and keeps local/state cards', () => {
    const html = readFileSync(
      join(__dirname, 'fixtures/internshala-coimbatore.html'),
      'utf8',
    )
    expect(html.length).toBeGreaterThan(50_000)
    const parsed = parseInternshalaHtml(html, {
      defaultLocation: 'Coimbatore',
      kind: 'internship',
    })
    expect(parsed.length).toBeGreaterThan(0)
    const filtered = filterInternshalaForSearch(parsed, {
      raw: 'Coimbatore',
      label: 'Coimbatore, Tamil Nadu, India',
      city: 'Coimbatore',
      originalPlace: 'Coimbatore',
      admin1: 'Tamil Nadu',
      country: 'India',
      countryCode: 'IN',
      currency: 'INR',
      currencySymbol: '₹',
      source: 'user',
    })
    expect(filtered.length).toBeGreaterThan(0)
    expect(filtered.some((row) => /coimbatore|chennai|tamil/i.test(row.location + row.url))).toBe(
      true,
    )
  })

  it('includes Tamil Nadu / Chennai widen URLs for Coimbatore internships', async () => {
    // internshalaUrls is not exported — exercise via fetch with mocked fetchImpl
    const { fetchInternshalaCandidates } = await import('../internshala')
    const urls: string[] = []
    await fetchInternshalaCandidates(
      {
        kind: 'internship',
        field: 'software',
        location: 'Coimbatore',
        workplace: 'any',
        skills: '',
        language: 'en',
      },
      {
        raw: 'Coimbatore',
        label: 'Coimbatore, Tamil Nadu, India',
        city: 'Coimbatore',
        originalPlace: 'Coimbatore',
        admin1: 'Tamil Nadu',
        country: 'India',
        countryCode: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
        source: 'user',
      },
      {
        fetchImpl: (async (input: RequestInfo | URL) => {
          urls.push(String(input))
          return new Response('<html></html>', { status: 200 })
        }) as typeof fetch,
      },
    )
    expect(urls.some((u) => /internship-in-coimbatore/.test(u))).toBe(true)
    expect(urls.some((u) => /internship-in-chennai|internship-in-tamil-nadu/.test(u))).toBe(true)
  })
})
