import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fetchAtsSeedCandidates } from '../ats-boards'
import {
  adzunaCountryFromLocation,
  joobleEndpointForLocation,
  type JobSearchEnv,
} from '../filters'
import { countryCodeFromText, resolveSearchLocation } from '../location-context'
import { listingFitsLocationTier } from '../location-match'
import { selectJobSources } from '../source-router'
import type { JobPoll } from '../poll'

const fixtures = path.join(__dirname, 'fixtures')

const env: JobSearchEnv = {
  adzunaAppId: 'app',
  adzunaApiKey: 'key',
  adzunaApiUrl: 'https://api.adzuna.com/v1/api',
  adzunaCountry: 'in',
  jobicyApiUrl: 'https://jobicy.com/api/v2/remote-jobs',
  joobleApiKey: 'us-key',
  joobleApiUrl: 'https://jooble.org/api',
  joobleApiKeys: { sg: 'sg-key', my: 'my-key', in: 'in-key' },
}

describe('Singapore, Southeast Asia, and India routing', () => {
  it('maps neighbourhoods and regional cities to the right country', () => {
    expect(countryCodeFromText('Tampines')).toBe('SG')
    expect(countryCodeFromText('One-North')).toBe('SG')
    expect(countryCodeFromText('Kuala Lumpur')).toBe('MY')
    expect(countryCodeFromText('Jakarta')).toBe('ID')
    expect(countryCodeFromText('Makati')).toBe('PH')
    expect(countryCodeFromText('Bangkok')).toBe('TH')
    expect(countryCodeFromText('Ho Chi Minh City')).toBe('VN')
    expect(countryCodeFromText('Mumbai')).toBe('IN')
    expect(countryCodeFromText('Karnataka')).toBe('IN')
  })

  it('sends Adzuna to Singapore and India, and not to Malaysia', () => {
    expect(adzunaCountryFromLocation('Tampines')).toBe('sg')
    expect(adzunaCountryFromLocation('Bengaluru, Karnataka')).toBe('in')
    expect(adzunaCountryFromLocation('Kuala Lumpur')).toBeNull()
  })

  it('picks the Jooble host and key for the search country', () => {
    expect(joobleEndpointForLocation('Singapore', env)).toEqual({
      apiUrl: 'https://sg.jooble.org/api',
      apiKey: 'sg-key',
      country: 'sg',
    })
    expect(joobleEndpointForLocation('Kuala Lumpur', env)?.apiUrl).toBe('https://my.jooble.org/api')
    expect(joobleEndpointForLocation('Jakarta', env)).toBeNull()
    expect(joobleEndpointForLocation('New York', { ...env, joobleApiKeys: {} })?.apiKey).toBe('us-key')
  })

  it('does not call Adzuna for a Kuala Lumpur search', () => {
    const poll: JobPoll = {
      kind: 'job',
      field: 'marketing',
      location: 'Kuala Lumpur',
      workplace: 'any',
      skills: '',
      language: 'en',
    }
    const sources = selectJobSources({
      poll,
      location: {
        countryCode: 'MY',
        city: 'Kuala Lumpur',
        label: 'Kuala Lumpur, Malaysia',
        country: 'Malaysia',
      },
      env: {
        adzunaAppId: 'app',
        adzunaApiKey: 'key',
        joobleApiKey: '',
        joobleApiKeys: { my: 'my-key' },
      },
    })
    expect(sources).not.toContain('adzuna')
    expect(sources).toContain('jooble')
  })

  it('keeps a Selangor marketing listing for a Kuala Lumpur country search', () => {
    expect(
      listingFitsLocationTier({
        listingLocation: 'Subang Jaya, Selangor, Malaysia',
        wanted: 'Kuala Lumpur',
        options: {
          scope: 'country',
          search: {
            city: 'Kuala Lumpur',
            region: 'Kuala Lumpur',
            country: 'Malaysia',
            countryCode: 'MY',
            admin1: 'Kuala Lumpur',
          },
        },
      })
    ).toBe(true)
  })

  it('resolves a Singapore neighbourhood without treating it as another country', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }))
    const resolved = await resolveSearchLocation({
      userLocation: 'Tampines',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(resolved.countryCode).toBe('SG')
    expect(resolved.country).toMatch(/singapore/i)
  })

  it('reads a recorded Workable widget and keeps the local marketing internship', async () => {
    const body = readFileSync(path.join(fixtures, 'workable-fundingsocieties.json'), 'utf8')
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('apply.workable.com/api/v1/widget/accounts/fundingsocieties')) {
        return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      return new Response('{}', { status: 404 })
    })
    const poll: JobPoll = {
      kind: 'job',
      field: 'marketing',
      location: 'Kuala Lumpur',
      workplace: 'any',
      skills: '',
      language: 'en',
    }
    const rows = await fetchAtsSeedCandidates(
      poll,
      {
        raw: 'Kuala Lumpur',
        label: 'Kuala Lumpur, Malaysia',
        city: 'Kuala Lumpur',
        region: 'Kuala Lumpur',
        country: 'Malaysia',
        countryCode: 'MY',
        currency: 'MYR',
        currencySymbol: 'RM',
        source: 'user',
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch }
    )
    expect(rows.some((row) => row.title === 'Digital Marketing Executive' && row.source === 'workable')).toBe(
      true
    )
    expect(rows.some((row) => row.title === 'Senior Backend Engineer')).toBe(false)
  })
})
