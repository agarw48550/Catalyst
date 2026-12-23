/** Resolve and rank job search locations (geo headers, geocoding, proximity). */

export type JobCountryCode = 'SG' | 'IN' | 'US' | 'GB' | 'AU' | 'CA' | 'OTHER'

export interface ResolvedLocation {
  raw: string
  label: string
  city?: string
  region?: string
  country?: string
  countryCode: JobCountryCode
  /** State / admin1 from geocode when available. */
  admin1?: string
  /** District / admin2 from geocode when available. */
  admin2?: string
  /** Original village/locality before widen. */
  originalPlace?: string
  latitude?: number
  longitude?: number
  /** Feature code from Open-Meteo (PPL, PPLA, ADM2, …). */
  featureCode?: string
  /** True when we widened from a village/locality to a larger admin area. */
  widened?: boolean
  widenNote?: string
  currency: string
  currencySymbol: string
  source: 'user' | 'geo' | 'geocode' | 'default'
}

export type LocationWidenScope = 'city' | 'district' | 'state' | 'country' | 'remote'

export interface LocationWidenStep {
  scope: LocationWidenScope
  matchLocation: string
  allowRemote: boolean
  note: string | null
  label: string
}

export interface GeoHeaders {
  country?: string | null
  region?: string | null
  city?: string | null
}

const COUNTRY_CURRENCY: Record<JobCountryCode, { currency: string; symbol: string }> = {
  SG: { currency: 'SGD', symbol: 'S$' },
  IN: { currency: 'INR', symbol: '₹' },
  US: { currency: 'USD', symbol: '$' },
  GB: { currency: 'GBP', symbol: '£' },
  AU: { currency: 'AUD', symbol: 'A$' },
  CA: { currency: 'CAD', symbol: 'C$' },
  OTHER: { currency: 'USD', symbol: '$' },
}

function moneyFor(code: JobCountryCode) {
  return COUNTRY_CURRENCY[code] || COUNTRY_CURRENCY.OTHER
}

export function countryCodeFromText(value: string | undefined | null): JobCountryCode {
  const text = (value || '').trim().toLowerCase()
  if (!text) return 'OTHER'
  if (/^(sg|singapore)$/i.test(text) || /\bsingapore\b|\bsg\b/.test(text)) return 'SG'
  if (
    /^(in|india)$/i.test(text) ||
    /\b(india|bharat|hindustan|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|bhubaneswar|coimbatore|madurai|nagpur|surat|patna|ranchi|guwahati|mysuru|mysore|mangalore|hosur|hosahalli|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|gujarat|rajasthan|uttar\s*pradesh|west\s*bengal|haryana|punjab|odisha)\b/.test(
      text
    )
  ) {
    return 'IN'
  }
  if (/^(gb|uk)$/i.test(text) || /\b(united kingdom|england|scotland|wales|london)\b/.test(text)) {
    return 'GB'
  }
  if (/^(us|usa)$/i.test(text) || /\b(united states|new york|san francisco|seattle|austin)\b/.test(text)) {
    return 'US'
  }
  if (/^(au|australia)$/i.test(text) || /\b(sydney|melbourne|australia)\b/.test(text)) return 'AU'
  if (/^(ca|canada)$/i.test(text) || /\b(toronto|vancouver|canada)\b/.test(text)) return 'CA'
  return 'OTHER'
}

export function countryCodeFromIso(iso: string | undefined | null): JobCountryCode {
  const code = (iso || '').trim().toUpperCase()
  if (code === 'SG') return 'SG'
  if (code === 'IN') return 'IN'
  if (code === 'GB' || code === 'UK') return 'GB'
  if (code === 'US') return 'US'
  if (code === 'AU') return 'AU'
  if (code === 'CA') return 'CA'
  return 'OTHER'
}

/** Read Vercel / Cloudflare geo headers from a Request. */
export function geoHeadersFromRequest(request: Request): GeoHeaders {
  const h = request.headers
  return {
    country:
      h.get('x-vercel-ip-country') ||
      h.get('cf-ipcountry') ||
      h.get('x-country-code') ||
      null,
    region:
      h.get('x-vercel-ip-country-region') ||
      h.get('x-vercel-ip-region') ||
      h.get('cf-region') ||
      null,
    city: h.get('x-vercel-ip-city') || h.get('cf-ipcity') || h.get('x-city') || null,
  }
}

export function resolvedFromGeoHeaders(geo: GeoHeaders): ResolvedLocation | null {
  const countryCode = countryCodeFromIso(geo.country)
  if (!geo.city && !geo.region && countryCode === 'OTHER' && !geo.country) return null
  const city = geo.city?.trim() || undefined
  const region = geo.region?.trim() || undefined
  const country =
    countryCode === 'SG'
      ? 'Singapore'
      : countryCode === 'IN'
        ? 'India'
        : geo.country?.trim() || undefined
  const label = [city, region, country].filter(Boolean).join(', ')
  if (!label) return null
  const money = moneyFor(countryCode)
  return {
    raw: label,
    label,
    city,
    region,
    country,
    countryCode,
    currency: money.currency,
    currencySymbol: money.symbol,
    source: 'geo',
  }
}

type OpenMeteoResult = {
  id?: number
  name?: string
  latitude?: number
  longitude?: number
  country_code?: string
  country?: string
  admin1?: string
  admin2?: string
  feature_code?: string
  population?: number
}

const geocodeCache = new Map<string, { at: number; value: ResolvedLocation | null }>()
const GEOCODE_TTL_MS = 6 * 60 * 60 * 1000

function featureIsLocality(code?: string): boolean {
  return Boolean(code && /^(PPL|PPLA|PPLA2|PPLA3|PPLA4|PPLX|PPLL)$/i.test(code))
}

function featureIsVillageSized(result: OpenMeteoResult): boolean {
  const pop = result.population
  if (typeof pop === 'number' && pop > 0 && pop < 50_000) return true
  // Open-Meteo uses PPL for many settlements; prefer admin2 when no city-level signal.
  if (result.feature_code === 'PPL' && result.admin2 && (!pop || pop < 80_000)) return true
  return false
}

export async function geocodeLocation(
  query: string,
  options: { fetchImpl?: typeof fetch; countryHint?: JobCountryCode } = {}
): Promise<ResolvedLocation | null> {
  const trimmed = query.replace(/\s+/g, ' ').trim()
  if (!trimmed || /^remote$/i.test(trimmed)) return null
  const cacheKey = `${options.countryHint || ''}|${trimmed.toLowerCase()}`
  const hit = geocodeCache.get(cacheKey)
  if (hit && Date.now() - hit.at < GEOCODE_TTL_MS) return hit.value

  const fetchImpl = options.fetchImpl ?? fetch
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', trimmed)
  url.searchParams.set('count', '5')
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')
  if (options.countryHint && options.countryHint !== 'OTHER') {
    url.searchParams.set('countryCode', options.countryHint)
  }

  try {
    const response = await fetchImpl(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(4_000),
    })
    if (!response.ok) {
      geocodeCache.set(cacheKey, { at: Date.now(), value: null })
      return null
    }
    const payload = (await response.json()) as { results?: OpenMeteoResult[] }
    const results = Array.isArray(payload.results) ? payload.results : []
    if (results.length === 0) {
      geocodeCache.set(cacheKey, { at: Date.now(), value: null })
      return null
    }

    let best = results[0]
    // Prefer an in-country hit when the free-text query did not pin a country.
    if (options.countryHint && options.countryHint !== 'OTHER') {
      best =
        results.find((row) => countryCodeFromIso(row.country_code) === options.countryHint) || best
    }

    const countryCode = countryCodeFromIso(best.country_code) || countryCodeFromText(best.country)
    const money = moneyFor(countryCode)
    let label = [best.name, best.admin2, best.admin1, best.country].filter(Boolean).join(', ')
    let widened = false
    let widenNote: string | undefined
    let city = best.name
    let region = best.admin2 || best.admin1
    let originalPlace: string | undefined

    if (featureIsVillageSized(best) && (best.admin2 || best.admin1)) {
      const district = best.admin2 || best.admin1
      widened = true
      originalPlace = best.name
      widenNote = `No jobs in ${best.name}; showing roles in ${district}`
      label = [district, best.admin1 && best.admin1 !== district ? best.admin1 : null, best.country]
        .filter(Boolean)
        .join(', ')
      city = district || best.name
      region = best.admin1 || best.admin2
    }

    const resolved: ResolvedLocation = {
      raw: trimmed,
      label,
      city: city || undefined,
      region: region || undefined,
      country: best.country || undefined,
      countryCode,
      admin1: best.admin1 || undefined,
      admin2: best.admin2 || undefined,
      originalPlace,
      latitude: typeof best.latitude === 'number' ? best.latitude : undefined,
      longitude: typeof best.longitude === 'number' ? best.longitude : undefined,
      featureCode: best.feature_code,
      widened,
      widenNote,
      currency: money.currency,
      currencySymbol: money.symbol,
      source: 'geocode',
    }
    geocodeCache.set(cacheKey, { at: Date.now(), value: resolved })
    return resolved
  } catch {
    geocodeCache.set(cacheKey, { at: Date.now(), value: null })
    return null
  }
}

export async function suggestLocations(
  query: string,
  options: { fetchImpl?: typeof fetch; limit?: number } = {}
): Promise<Array<{ label: string; city?: string; region?: string; country?: string; countryCode: JobCountryCode }>> {
  const trimmed = query.replace(/\s+/g, ' ').trim()
  if (trimmed.length < 2) return []
  const fetchImpl = options.fetchImpl ?? fetch
  const limit = options.limit ?? 6
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', trimmed)
  url.searchParams.set('count', String(Math.min(12, limit * 2)))
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')
  try {
    const response = await fetchImpl(url.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(3_500),
    })
    if (!response.ok) return []
    const payload = (await response.json()) as { results?: OpenMeteoResult[] }
    const results = Array.isArray(payload.results) ? payload.results : []
    return results.slice(0, limit).map((row) => {
      const countryCode = countryCodeFromIso(row.country_code)
      return {
        label: [row.name, row.admin2, row.admin1, row.country].filter(Boolean).join(', '),
        city: row.name,
        region: row.admin2 || row.admin1,
        country: row.country,
        countryCode,
      }
    })
  } catch {
    return []
  }
}

export async function resolveSearchLocation(input: {
  userLocation?: string | null
  geo?: GeoHeaders
  fetchImpl?: typeof fetch
}): Promise<ResolvedLocation> {
  const user = (input.userLocation || '').trim()
  if (user && !/^remote$/i.test(user)) {
    const geocoded = await geocodeLocation(user, {
      fetchImpl: input.fetchImpl,
      countryHint: countryCodeFromText(user),
    })
    if (geocoded) {
      return { ...geocoded, raw: user, source: geocoded.source === 'geocode' ? 'user' : geocoded.source }
    }
    const code = countryCodeFromText(user)
    const money = moneyFor(code)
    return {
      raw: user,
      label: user,
      countryCode: code,
      currency: money.currency,
      currencySymbol: money.symbol,
      source: 'user',
    }
  }
  if (/^remote$/i.test(user)) {
    const money = moneyFor('OTHER')
    return {
      raw: 'Remote',
      label: 'Remote',
      countryCode: 'OTHER',
      currency: money.currency,
      currencySymbol: money.symbol,
      source: 'user',
    }
  }
  const fromGeo = input.geo ? resolvedFromGeoHeaders(input.geo) : null
  if (fromGeo) {
    const geocoded = await geocodeLocation(fromGeo.label, {
      fetchImpl: input.fetchImpl,
      countryHint: fromGeo.countryCode,
    })
    if (geocoded) return { ...geocoded, source: 'geo' }
    return fromGeo
  }
  const money = moneyFor('IN')
  return {
    raw: 'India',
    label: 'India',
    country: 'India',
    countryCode: 'IN',
    currency: money.currency,
    currencySymbol: money.symbol,
    source: 'default',
  }
}

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLon = toRad(bLon - aLon)
  const lat1 = toRad(aLat)
  const lat2 = toRad(bLat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Progressive widen steps: city → district → state → country → remote.
 * Used after gather when a narrow place returns too few listings.
 */
export function buildLocationWidenSteps(location: ResolvedLocation): LocationWidenStep[] {
  const country = location.country || (location.countryCode === 'IN' ? 'India' : location.countryCode === 'SG' ? 'Singapore' : 'the region')
  const original = location.originalPlace || location.raw || location.city || 'here'
  const district = location.admin2 || (location.widened ? location.city : undefined)
  const state = location.admin1 || location.region
  const city = location.originalPlace ? location.originalPlace : location.city

  const steps: LocationWidenStep[] = []
  if (city) {
    steps.push({
      scope: 'city',
      matchLocation: city,
      allowRemote: false,
      note: null,
      label: [city, state, country].filter(Boolean).join(', '),
    })
  }
  if (district && district.toLowerCase() !== (city || '').toLowerCase()) {
    steps.push({
      scope: 'district',
      matchLocation: district,
      allowRemote: false,
      note: `No jobs in ${original}; showing roles in ${district}`,
      label: [district, state && state !== district ? state : null, country].filter(Boolean).join(', '),
    })
  }
  if (state && state.toLowerCase() !== (district || '').toLowerCase()) {
    steps.push({
      scope: 'state',
      matchLocation: state,
      allowRemote: false,
      note: `No jobs in ${original}; showing roles across ${state}`,
      label: [state, country].filter(Boolean).join(', '),
    })
  }
  steps.push({
    scope: 'country',
    matchLocation: country,
    allowRemote: false,
    note: `No jobs near ${original}; showing roles across ${country}`,
    label: country,
  })
  steps.push({
    scope: 'remote',
    matchLocation: country,
    allowRemote: true,
    note: `No local roles near ${original}; including remote roles open to ${country}`,
    label: `Remote · ${country}`,
  })
  return steps
}

/**
 * Score how well a listing location matches the resolved search place.
 * Higher is better: same city (100) > nearby (80) > region (60) > country (40) > remote (20) > other (0).
 */
export function proximityScore(input: {
  listingLocation?: string | null
  listingRemote?: boolean
  search: ResolvedLocation
  listingCoords?: { latitude: number; longitude: number } | null
}): number {
  if (input.listingRemote || /^remote$/i.test(input.listingLocation || '')) return 20
  const place = (input.listingLocation || '').toLowerCase()
  if (!place) return 10
  const city = (input.search.city || '').toLowerCase()
  const region = (input.search.region || '').toLowerCase()
  const country = (input.search.country || '').toLowerCase()

  if (city && place.includes(city)) return 100
  if (
    input.listingCoords &&
    typeof input.search.latitude === 'number' &&
    typeof input.search.longitude === 'number'
  ) {
    const km = haversineKm(
      input.search.latitude,
      input.search.longitude,
      input.listingCoords.latitude,
      input.listingCoords.longitude
    )
    if (km <= 30) return 85
    if (km <= 80) return 70
  }
  if (region && place.includes(region)) return 60
  if (country && place.includes(country)) return 40
  if (input.search.countryCode === 'SG' && /\bsingapore\b|\bsg\b/i.test(place)) return 90
  if (input.search.countryCode === 'IN' && /\bindia\b/i.test(place)) return 35
  return 0
}

export function clearGeocodeCache(): void {
  geocodeCache.clear()
}

export { featureIsLocality }
