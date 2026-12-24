import { describe, expect, it, vi } from 'vitest'
import {
  buildLocationWidenSteps,
  clearGeocodeCache,
  countryCodeFromText,
  proximityScore,
  resolveSearchLocation,
  suggestLocations,
} from '../location-context'

describe('location-context', () => {
  it('maps Indian cities to IN and Singapore to SG', () => {
    expect(countryCodeFromText('Pune')).toBe('IN')
    expect(countryCodeFromText('Singapore')).toBe('SG')
  })

  it('ranks same city above country and remote', () => {
    const search = {
      raw: 'Pune',
      label: 'Pune, Maharashtra, India',
      city: 'Pune',
      region: 'Maharashtra',
      country: 'India',
      countryCode: 'IN' as const,
      currency: 'INR',
      currencySymbol: '₹',
      source: 'user' as const,
    }
    expect(
      proximityScore({ listingLocation: 'Pune, Maharashtra', search })
    ).toBeGreaterThan(proximityScore({ listingLocation: 'Mumbai, India', search }))
    expect(
      proximityScore({ listingLocation: 'Mumbai, India', search })
    ).toBeGreaterThan(proximityScore({ listingRemote: true, search }))
  })

  it('ranks an in-state city above remote for a Karnataka village search', () => {
    const search = {
      raw: 'Hosahalli',
      label: 'Hosahalli, Hassan district, Karnataka, India',
      city: 'Hosahalli',
      originalPlace: 'Hosahalli',
      region: 'Karnataka',
      admin1: 'Karnataka',
      country: 'India',
      countryCode: 'IN' as const,
      currency: 'INR',
      currencySymbol: '₹',
      source: 'user' as const,
    }
    expect(
      proximityScore({ listingLocation: 'Bengaluru, India', search }),
    ).toBeGreaterThan(proximityScore({ listingRemote: true, listingLocation: 'Remote, India', search }))
  })

  it('suggests locations via Open-Meteo-shaped payloads', async () => {
    clearGeocodeCache()
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              name: 'Pune',
              admin1: 'Maharashtra',
              country: 'India',
              country_code: 'IN',
              latitude: 18.5,
              longitude: 73.8,
              feature_code: 'PPLA',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const suggestions = await suggestLocations('Pune', { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(suggestions[0]?.label).toMatch(/Pune/)
    expect(suggestions[0]?.countryCode).toBe('IN')
  })

  it('widens village-sized places to the district note', async () => {
    clearGeocodeCache()
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              name: 'TinyVillage',
              admin1: 'Maharashtra',
              admin2: 'Pune',
              country: 'India',
              country_code: 'IN',
              latitude: 18.4,
              longitude: 73.9,
              feature_code: 'PPL',
              population: 1200,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const resolved = await resolveSearchLocation({
      userLocation: 'TinyVillage',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(resolved.widened).toBe(true)
    expect(resolved.widenNote).toMatch(/TinyVillage/i)
    expect(resolved.originalPlace).toBe('TinyVillage')
    expect(resolved.city).toBe('TinyVillage')
    expect(resolved.admin2).toBe('Pune')
  })

  it('builds city → radius → district → state → country → remote widen steps', () => {
    const steps = buildLocationWidenSteps({
      raw: 'Hosahalli, Karnataka',
      label: 'Hosahalli, Karnataka, India',
      city: 'Hosahalli',
      region: 'Karnataka',
      country: 'India',
      countryCode: 'IN',
      admin1: 'Karnataka',
      admin2: 'Hassan',
      originalPlace: 'Hosahalli',
      latitude: 13.0,
      longitude: 76.0,
      currency: 'INR',
      currencySymbol: '₹',
      source: 'user',
    })
    expect(steps.map((step) => step.scope)).toEqual([
      'city',
      'radius',
      'district',
      'state',
      'country',
      'remote',
    ])
    expect(steps[0]?.note).toBeNull()
    expect(steps[1]?.scope).toBe('radius')
    expect(steps[1]?.maxKm).toBe(80)
    expect(steps[2]?.note).toMatchObject({ type: 'no_jobs_district', place: 'Hosahalli' })
    expect(String(steps[2]?.note && 'scope' in steps[2].note ? steps[2].note.scope : '')).toMatch(
      /Hassan/i
    )
    expect(steps[3]?.note).toMatchObject({
      type: 'no_jobs_state',
      place: 'Hosahalli',
      scope: 'Karnataka',
    })
    expect(steps[4]?.note).toMatchObject({
      type: 'no_jobs_country',
      place: 'Hosahalli',
      scope: 'India',
    })
    expect(steps[5]?.allowRemote).toBe(true)
  })

  it('resolves Coimbatore to the city, not Coimbatore Bazaar', async () => {
    clearGeocodeCache()
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              name: 'Coimbatore Bazaar',
              admin1: 'Tamil Nadu',
              admin2: 'Coimbatore district',
              country: 'India',
              country_code: 'IN',
              latitude: 10.993,
              longitude: 76.96,
              feature_code: 'PPLX',
            },
            {
              name: 'Coimbatore',
              admin1: 'Tamil Nadu',
              admin2: 'Coimbatore district',
              country: 'India',
              country_code: 'IN',
              latitude: 11.005,
              longitude: 76.96,
              feature_code: 'PPL',
              population: 2_136_916,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const resolved = await resolveSearchLocation({
      userLocation: 'Coimbatore',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(resolved.city).toMatch(/^Coimbatore$/i)
    expect(resolved.admin1).toMatch(/Tamil Nadu/i)
    expect(resolved.label).not.toMatch(/Bazaar/i)
  })

  it('suggests Hosahalli with Vijayanagara district disambiguation', async () => {
    clearGeocodeCache()
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              name: 'Hosahalli',
              admin1: 'Karnataka',
              admin2: 'Vijayanagar',
              country: 'India',
              country_code: 'IN',
              feature_code: 'PPL',
            },
            {
              name: 'Hosahalli',
              admin1: 'Karnataka',
              admin2: 'Bijāpur District',
              country: 'India',
              country_code: 'IN',
              feature_code: 'PPL',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const suggestions = await suggestLocations('Hosahalli', {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      limit: 4,
    })
    expect(suggestions[0]?.label).toMatch(/Vijayanagara district/i)
    expect(suggestions.some((row) => /Bij/i.test(row.label))).toBe(true)
  })
})
