import { describe, expect, it } from 'vitest'
import {
  cityAliasesFor,
  displayCompanyName,
  formatDistrictLabel,
  listingFitsLocationTier,
  listingMatchesCity,
  normalizeListingLocation,
} from '../location-match'
// listingFitsLocationTier covers state city→state mapping

describe('location-match', () => {
  it('maps Bangalore ↔ Bengaluru aliases', () => {
    expect(cityAliasesFor('Bengaluru')).toContain('bangalore')
    expect(listingMatchesCity('Bangalore, India', 'Bengaluru')).toBe(true)
    expect(listingMatchesCity('Gurugram, India', 'Gurgaon')).toBe(true)
  })

  it('normalizes messy listing locations', () => {
    expect(normalizeListingLocation('bangalore, , India')).toBe('Bengaluru, India')
    expect(normalizeListingLocation('Chennai, , in')).toBe('Chennai, India')
  })

  it('maps ATS display company names and strips Back artifacts', () => {
    expect(displayCompanyName('razorpaysoftwareprivatelimited')).toBe('Razorpay')
    expect(displayCompanyName('Zscaler Back')).toBe('Zscaler')
    expect(displayCompanyName('Twilio Back')).toBe('Twilio')
    expect(displayCompanyName('Git Lab')).toBe('GitLab')
    expect(displayCompanyName('Product Management')).toBe('')
  })

  it('formats Vijayanagara as a district label', () => {
    expect(formatDistrictLabel('Vijayanagar', 'Karnataka')).toBe('Vijayanagara district')
    expect(formatDistrictLabel('Hassan', 'Karnataka')).toMatch(/district/i)
  })

  it('matches Chennai listings to Tamil Nadu state tier', () => {
    expect(
      listingFitsLocationTier({
        listingLocation: 'Chennai, India',
        wanted: 'Coimbatore',
        options: {
          scope: 'state',
          search: {
            city: 'Coimbatore',
            admin1: 'Tamil Nadu',
            countryCode: 'IN',
            country: 'India',
          },
        },
      })
    ).toBe(true)
    expect(
      listingFitsLocationTier({
        listingLocation: 'Bengaluru, India',
        wanted: 'Coimbatore',
        options: {
          scope: 'state',
          search: {
            city: 'Coimbatore',
            admin1: 'Tamil Nadu',
            countryCode: 'IN',
            country: 'India',
          },
        },
      })
    ).toBe(false)
  })

  it('keeps city tier from swallowing same-country listings', () => {
    expect(
      listingFitsLocationTier({
        listingLocation: 'Mumbai, India',
        wanted: 'Bengaluru',
        options: {
          scope: 'city',
          search: { city: 'Bengaluru', countryCode: 'IN', country: 'India' },
          cityAliases: cityAliasesFor('Bengaluru'),
        },
      })
    ).toBe(false)
    expect(
      listingFitsLocationTier({
        listingLocation: 'Bengaluru, India',
        wanted: 'Bengaluru',
        options: {
          scope: 'city',
          search: { city: 'Bengaluru', countryCode: 'IN', country: 'India' },
          cityAliases: cityAliasesFor('Bengaluru'),
        },
      })
    ).toBe(true)
    expect(
      listingFitsLocationTier({
        listingLocation: 'Mumbai, India',
        wanted: 'Bengaluru',
        options: {
          scope: 'country',
          search: { city: 'Bengaluru', countryCode: 'IN', country: 'India' },
        },
      })
    ).toBe(true)
  })
})
