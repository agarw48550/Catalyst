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
    expect(resolved.label).toMatch(/Pune/)
  })

  it('builds city → district → state → country → remote widen steps', () => {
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
      currency: 'INR',
      currencySymbol: '₹',
      source: 'user',
    })
    expect(steps.map((step) => step.scope)).toEqual([
      'city',
      'district',
      'state',
      'country',
      'remote',
    ])
    expect(steps[0]?.note).toBeNull()
    expect(steps[1]?.note).toMatch(/Hassan/i)
    expect(steps[2]?.note).toMatch(/Karnataka/i)
    expect(steps[3]?.note).toMatch(/India/i)
    expect(steps[4]?.allowRemote).toBe(true)
  })
})
