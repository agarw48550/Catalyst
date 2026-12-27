/** Resolve and rank job search locations (geo headers, geocoding, proximity). */

import {
  cityAliasesFor,
  formatDistrictLabel,
  listingMatchesState,
  normalizeCityKey,
} from './location-match'
import type { JobWidenNote } from './widen-note'
import { formatWidenNotesEnglish } from './widen-note'

export type JobCountryCode =
  | 'SG'
  | 'MY'
  | 'ID'
  | 'PH'
  | 'TH'
  | 'VN'
  | 'IN'
  | 'US'
  | 'GB'
  | 'AU'
  | 'CA'
  | 'OTHER'

/** Singapore planning areas and neighbourhoods people type instead of "Singapore". */
export const SINGAPORE_NEIGHBOURHOODS = [
  'jurong',
  'jurong east',
  'jurong west',
  'tampines',
  'woodlands',
  'bedok',
  'yishun',
  'ang mo kio',
  'clementi',
  'one north',
  'one-north',
  'changi',
  'cbd',
  'raffles place',
  'marina bay',
  'orchard',
  'bugis',
  'paya lebar',
  'toa payoh',
  'bishan',
  'hougang',
  'sengkang',
  'punggol',
  'pasir ris',
  'bukit batok',
  'bukit panjang',
  'choa chu kang',
  'queenstown',
  'tiong bahru',
  'harbourfront',
  'sentosa',
  'tuas',
  'seletar',
  'novena',
  'newton',
  'lavender',
  'kallang',
  'geylang',
  'marine parade',
  'katong',
  'east coast',
  'science park',
  'buona vista',
  'dover',
  'commonwealth',
  'redhill',
  'outram',
  'chinatown',
  'little india',
  'serangoon',
  'kovan',
  'admiralty',
  'sembawang',
  'canberra',
  'marsiling',
  'pioneer',
  'boon lay',
  'lakeside',
  'chinese garden',
  'beauty world',
  'holland village',
  'bukit timah',
  'upper thomson',
  'macpherson',
  'tai seng',
  'ubi',
  'eunos',
  'kembangan',
  'simei',
  'tanah merah',
  'expo',
  'changi business park',
  'one north',
  'fusionopolis',
  'mediapolis',
  'mapletree',
  'ayer rajah',
  'international business park',
  'cleantech park',
] as const

const SG_NEIGHBOURHOOD_RE = new RegExp(
  `\\b(?:${SINGAPORE_NEIGHBOURHOODS.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\s+/g, '\\s+')).join('|')})\\b`,
  'i'
)

const MY_PLACE_RE =
  /\b(?:malaysia|kuala\s*lumpur|\bkl\b|george\s*town|penang|pulau\s*pinang|johor(?:\s*bahru)?|selangor|cyberjaya|putrajaya|petaling\s*jaya|shah\s*alam|subang(?:\s*jaya)?|klang|puchong|cheras|bangsar|mont\s*kiara|damansara|sunway|sepang|nilai|seremban|melaka|malacca|ipoh|kuching|kota\s*kinabalu|miri|kuantan|alor\s*setar|iskandar)\b/i

const ID_PLACE_RE =
  /\b(?:indonesia|jakarta|bandung|surabaya|medan|semarang|yogyakarta|jogja|denpasar|bali|makassar|palembang|bekasi|tangerang|depok|bogor|batam|malang|solo|surakarta)\b/i

const PH_PLACE_RE =
  /\b(?:philippines|manila|makati|taguig|pasig|quezon\s*city|cebu|davao|bgc|bonifacio|ortigas|alabang|pasay|mandaluyong)\b/i

const TH_PLACE_RE =
  /\b(?:thailand|bangkok|chiang\s*mai|phuket|nonthaburi|chonburi|pattaya|khon\s*kaen)\b/i

const VN_PLACE_RE =
  /\b(?:vietnam|viet\s*nam|ho\s*chi\s*minh|saigon|hanoi|ha\s*noi|da\s*nang|hai\s*phong|can\s*tho)\b/i

const IN_PLACE_RE =
  /\b(?:india|bharat|hindustan|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|bhubaneswar|coimbatore|madurai|nagpur|surat|patna|ranchi|guwahati|mysuru|mysore|mangalore|hosur|hosahalli|visakhapatnam|vijayawada|vadodara|nashik|thane|navi\s*mumbai|faridabad|ghaziabad|chandigarh|mohali|trivandrum|thiruvananthapuram|kozhikode|thrissur|hubli|hubballi|belagavi|mangaluru|tiruchirappalli|trichy|salem|warangal|raipur|dehradun|shimla|gangtok|imphal|shillong|agartala|puducherry|pondicherry|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|gujarat|rajasthan|uttar\s*pradesh|west\s*bengal|haryana|punjab|odisha|bihar|madhya\s*pradesh|andhra\s*pradesh|assam|goa|jharkhand|chhattisgarh|uttarakhand|himachal\s*pradesh|jammu|kashmir)\b/i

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
  /** English join for logs / legacy clients. Prefer `widenNotes`. */
  widenNote?: string
  /** Structured widen / kind notes for client i18n. */
  widenNotes?: JobWidenNote[]
  currency: string
  currencySymbol: string
  source: 'user' | 'geo' | 'geocode' | 'default'
}

export type LocationWidenScope = 'city' | 'radius' | 'district' | 'state' | 'country' | 'remote'

export interface LocationWidenStep {
  scope: LocationWidenScope
  matchLocation: string
  allowRemote: boolean
  note: JobWidenNote | null
  label: string
  /** Radius tier max distance in km. */
  maxKm?: number
  cityAliases?: string[]
}

export interface GeoHeaders {
  country?: string | null
  region?: string | null
  city?: string | null
}

const COUNTRY_CURRENCY: Record<JobCountryCode, { currency: string; symbol: string }> = {
  SG: { currency: 'SGD', symbol: 'S$' },
  MY: { currency: 'MYR', symbol: 'RM' },
  ID: { currency: 'IDR', symbol: 'Rp' },
  PH: { currency: 'PHP', symbol: '₱' },
  TH: { currency: 'THB', symbol: '฿' },
  VN: { currency: 'VND', symbol: '₫' },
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
  if (/^(sg|singapore)$/i.test(text) || /\bsingapore\b|\bsg\b/.test(text) || SG_NEIGHBOURHOOD_RE.test(text)) {
    return 'SG'
  }
  if (/^(my|malaysia)$/i.test(text) || MY_PLACE_RE.test(text)) return 'MY'
  if (/^(id|indonesia)$/i.test(text) || ID_PLACE_RE.test(text)) return 'ID'
  if (/^(ph|philippines)$/i.test(text) || PH_PLACE_RE.test(text)) return 'PH'
  if (/^(th|thailand)$/i.test(text) || TH_PLACE_RE.test(text)) return 'TH'
  if (/^(vn|vietnam)$/i.test(text) || VN_PLACE_RE.test(text)) return 'VN'
  if (/^(in|india)$/i.test(text) || IN_PLACE_RE.test(text)) {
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
  if (code === 'MY') return 'MY'
  if (code === 'ID') return 'ID'
  if (code === 'PH') return 'PH'
  if (code === 'TH') return 'TH'
  if (code === 'VN') return 'VN'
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

/** Well-known cities — used when Open-Meteo returns a suburb/bazaar/airport first. */
const KNOWN_CITY_FALLBACKS: Record<
  string,
  {
    name: string
    admin1?: string
    admin2?: string
    country: string
    countryCode: JobCountryCode
    latitude: number
    longitude: number
    population?: number
  }
> = {
  coimbatore: {
    name: 'Coimbatore',
    admin1: 'Tamil Nadu',
    admin2: 'Coimbatore',
    country: 'India',
    countryCode: 'IN',
    latitude: 11.0168,
    longitude: 76.9558,
    population: 2_000_000,
  },
  bengaluru: {
    name: 'Bengaluru',
    admin1: 'Karnataka',
    admin2: 'Bengaluru Urban',
    country: 'India',
    countryCode: 'IN',
    latitude: 12.9716,
    longitude: 77.5946,
    population: 8_000_000,
  },
  bangalore: {
    name: 'Bengaluru',
    admin1: 'Karnataka',
    admin2: 'Bengaluru Urban',
    country: 'India',
    countryCode: 'IN',
    latitude: 12.9716,
    longitude: 77.5946,
    population: 8_000_000,
  },
  chennai: {
    name: 'Chennai',
    admin1: 'Tamil Nadu',
    admin2: 'Chennai',
    country: 'India',
    countryCode: 'IN',
    latitude: 13.0827,
    longitude: 80.2707,
    population: 7_000_000,
  },
  mumbai: {
    name: 'Mumbai',
    admin1: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    latitude: 19.076,
    longitude: 72.8777,
    population: 12_000_000,
  },
  hyderabad: {
    name: 'Hyderabad',
    admin1: 'Telangana',
    country: 'India',
    countryCode: 'IN',
    latitude: 17.385,
    longitude: 78.4867,
    population: 6_000_000,
  },
  pune: {
    name: 'Pune',
    admin1: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    latitude: 18.5204,
    longitude: 73.8567,
    population: 3_000_000,
  },
  singapore: {
    name: 'Singapore',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.3521,
    longitude: 103.8198,
    population: 5_000_000,
  },
  tampines: {
    name: 'Singapore',
    admin2: 'Tampines',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.3496,
    longitude: 103.9568,
    population: 230_000,
  },
  jurong: {
    name: 'Singapore',
    admin2: 'Jurong',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.3329,
    longitude: 103.7436,
    population: 260_000,
  },
  'one-north': {
    name: 'Singapore',
    admin2: 'One-North',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.2996,
    longitude: 103.7874,
    population: 20_000,
  },
  onenorth: {
    name: 'Singapore',
    admin2: 'One-North',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.2996,
    longitude: 103.7874,
    population: 20_000,
  },
  changi: {
    name: 'Singapore',
    admin2: 'Changi',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.3644,
    longitude: 103.9915,
    population: 2_000,
  },
  woodlands: {
    name: 'Singapore',
    admin2: 'Woodlands',
    country: 'Singapore',
    countryCode: 'SG',
    latitude: 1.4382,
    longitude: 103.789,
    population: 250_000,
  },
  kualalumpur: {
    name: 'Kuala Lumpur',
    admin1: 'Kuala Lumpur',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 3.139,
    longitude: 101.6869,
    population: 1_800_000,
  },
  kl: {
    name: 'Kuala Lumpur',
    admin1: 'Kuala Lumpur',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 3.139,
    longitude: 101.6869,
    population: 1_800_000,
  },
  penang: {
    name: 'George Town',
    admin1: 'Penang',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 5.4141,
    longitude: 100.3288,
    population: 700_000,
  },
  johorbahru: {
    name: 'Johor Bahru',
    admin1: 'Johor',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 1.4927,
    longitude: 103.7414,
    population: 800_000,
  },
  petalingjaya: {
    name: 'Petaling Jaya',
    admin1: 'Selangor',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 3.1073,
    longitude: 101.6067,
    population: 600_000,
  },
  cyberjaya: {
    name: 'Cyberjaya',
    admin1: 'Selangor',
    country: 'Malaysia',
    countryCode: 'MY',
    latitude: 2.9213,
    longitude: 101.6559,
    population: 80_000,
  },
  jakarta: {
    name: 'Jakarta',
    admin1: 'Jakarta',
    country: 'Indonesia',
    countryCode: 'ID',
    latitude: -6.2088,
    longitude: 106.8456,
    population: 10_000_000,
  },
  bandung: {
    name: 'Bandung',
    admin1: 'West Java',
    country: 'Indonesia',
    countryCode: 'ID',
    latitude: -6.9175,
    longitude: 107.6191,
    population: 2_500_000,
  },
  surabaya: {
    name: 'Surabaya',
    admin1: 'East Java',
    country: 'Indonesia',
    countryCode: 'ID',
    latitude: -7.2575,
    longitude: 112.7521,
    population: 2_800_000,
  },
  bali: {
    name: 'Denpasar',
    admin1: 'Bali',
    country: 'Indonesia',
    countryCode: 'ID',
    latitude: -8.6705,
    longitude: 115.2126,
    population: 700_000,
  },
}

function isMetroNeighbourhoodAdmin2(admin2: string | undefined, admin1: string | undefined): boolean {
  const a2 = (admin2 || '').trim()
  const a1 = (admin1 || '').trim()
  // Bengaluru ward named Vijayanagar — not Vijayanagara district.
  if (/^vijayanagar$/i.test(a2) && /bengaluru|bangalore|urban/i.test(a1 + ' ' + a2)) return true
  if (/^(indiranagar|koramangala|whitefield|hsr|jayanagar|btm)$/i.test(a2)) return true
  if (/^(bengaluru urban|bangalore urban)$/i.test(a2) && /^vijayanagar/i.test(a2)) return true
  return false
}

/**
 * Rank Open-Meteo hits. Prefer exact city names + population for city queries;
 * for ambiguous villages (many same-name hits), prefer rural districts over metro wards.
 */
function rankGeocodeResults(
  results: OpenMeteoResult[],
  query: string,
  countryHint?: JobCountryCode
): OpenMeteoResult[] {
  const placeToken = normalizeCityKey(query.split(',')[0] || query)
  const queryLower = query.toLowerCase()
  const queryStateHint = normalizeCityKey(
    query
      .split(',')
      .slice(1)
      .join(' ')
      .replace(/\b(india|singapore)\b/gi, '')
  )
  const sameNameHits = results.filter(
    (row) => normalizeCityKey(row.name || '') === placeToken
  ).length
  const ambiguousVillage = sameNameHits >= 3 || (sameNameHits >= 2 && (!results[0]?.population || results[0].population < 50_000))

  const score = (row: OpenMeteoResult): number => {
    let s = 0
    const name = normalizeCityKey(row.name || '')
    const admin1 = normalizeCityKey(row.admin1 || '')
    const admin2 = normalizeCityKey(row.admin2 || '')
    const code = row.feature_code || ''

    if (countryHint && countryHint !== 'OTHER') {
      if (countryCodeFromIso(row.country_code) === countryHint) s += 40
      else s -= 40
    }

    // Exact country match (e.g. query "Singapore" → country Singapore over SA place).
    const countryName = normalizeCityKey(row.country || '')
    if (placeToken && countryName === placeToken && name === placeToken) s += 200
    else if (placeToken && countryName === placeToken) s += 90

    if (name === placeToken) s += 120
    else if (name.startsWith(placeToken + ' ') || name.endsWith(' ' + placeToken)) s += 25
    else if (name.includes(placeToken)) s += 10

    // "Coimbatore Bazaar" / airport / upland should lose to "Coimbatore".
    if (name !== placeToken && placeToken.length >= 4 && name.includes(placeToken) && name.length > placeToken.length + 2) {
      s -= 80
    }
    if (/bazaar|airport|upland|cantonment|junction|road|nagar$/i.test(row.name || '') && name !== placeToken) {
      s -= 60
    }
    if (/^(AIRP|UPLD|STM|MT|RSTN)$/i.test(code)) s -= 100
    if (/^PPLX$/i.test(code)) s -= 35
    if (/^PPLA2?$/i.test(code)) s += 35
    if (/^PPLA$/i.test(code)) s += 20

    const pop = typeof row.population === 'number' ? row.population : 0
    if (!ambiguousVillage) {
      if (pop > 1_000_000) s += 80
      else if (pop > 200_000) s += 55
      else if (pop > 50_000) s += 30
      else if (pop > 0) s += 5
    } else {
      // Ambiguous villages: demote metro neighbourhoods; prefer named rural districts.
      if (isMetroNeighbourhoodAdmin2(row.admin2, row.admin1)) s -= 100
      if (/bengaluru urban|bangalore urban|mumbai suburban/i.test(row.admin2 || '')) s -= 60
      if (/vijayanagar/i.test(row.admin2 || '') && !/urban|bengaluru|bangalore/i.test(row.admin1 || '')) {
        s += 40
      }
      if (pop > 100_000) s -= 20
      if (queryStateHint && admin1.includes(queryStateHint)) s += 30
    }

    if (queryStateHint && (admin1.includes(queryStateHint) || admin2.includes(queryStateHint))) s += 25
    if (/\bkarnataka\b/.test(queryLower) && /karnataka/.test(admin1)) s += 15
    if (/\btamil\b/.test(queryLower) && /tamil/.test(admin1)) s += 15

    return s
  }

  return [...results].sort((a, b) => score(b) - score(a))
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
    let results = Array.isArray(payload.results) ? payload.results : []
    const placeToken = normalizeCityKey(trimmed.split(',')[0] || trimmed)
    const known = KNOWN_CITY_FALLBACKS[placeToken]
    if (results.length === 0 && known) {
      results = [
        {
          name: known.name,
          admin1: known.admin1,
          admin2: known.admin2,
          country: known.country,
          country_code: known.countryCode,
          latitude: known.latitude,
          longitude: known.longitude,
          feature_code: 'PPLA',
          population: known.population,
        },
      ]
    }
    if (results.length === 0) {
      geocodeCache.set(cacheKey, { at: Date.now(), value: null })
      return null
    }

    let ranked = rankGeocodeResults(results, trimmed, options.countryHint)
    // If Open-Meteo only returned bazaar/airport noise for a known city, force the fallback.
    const top = ranked[0]
    const topName = normalizeCityKey(top?.name || '')
    if (
      known &&
      topName !== placeToken &&
      topName !== normalizeCityKey(known.name) &&
      (topName.includes(placeToken) || !topName)
    ) {
      ranked = [
        {
          name: known.name,
          admin1: known.admin1,
          admin2: known.admin2,
          country: known.country,
          country_code: known.countryCode,
          latitude: known.latitude,
          longitude: known.longitude,
          feature_code: 'PPLA',
          population: known.population,
        },
        ...ranked,
      ]
    }
    const best = ranked[0]

    const countryCode = countryCodeFromIso(best.country_code) || countryCodeFromText(best.country)
    const money = moneyFor(countryCode)
    // Prefer the user's city token over Open-Meteo compound names ("Coimbatore Bazaar").
    const userCity =
      placeToken &&
      (normalizeCityKey(best.name || '') === placeToken ||
        cityAliasesFor(placeToken).includes(normalizeCityKey(best.name || '')) ||
        normalizeCityKey(best.name || '').startsWith(placeToken))
        ? trimmed.split(',')[0]?.trim() || best.name
        : best.name
    const displayCity =
      known && normalizeCityKey(userCity || '') === placeToken
        ? known.name
        : userCity || best.name
    const districtLabel = formatDistrictLabel(best.admin2, best.admin1)
    let label = [displayCity, districtLabel || best.admin2, best.admin1, best.country]
      .filter(Boolean)
      .join(', ')
    let widened = false
    let widenNotes: JobWidenNote[] | undefined
    let city = displayCity
    let region = best.admin1 || best.admin2
    let originalPlace: string | undefined

    if (featureIsVillageSized(best) && (best.admin2 || best.admin1)) {
      const district = formatDistrictLabel(best.admin2, best.admin1) || best.admin2 || best.admin1 || ''
      widened = true
      originalPlace = displayCity || best.name
      city = displayCity || best.name
      region = best.admin1 || best.admin2
      label = [
        originalPlace,
        district,
        best.admin1 && best.admin1 !== best.admin2 ? best.admin1 : null,
        best.country,
      ]
        .filter(Boolean)
        .join(', ')
      // Soft note until gather confirms; aggregate overwrites with truthful tier note.
      widenNotes = [{ type: 'searching_near', place: originalPlace, scope: district }]
    }

    const resolved: ResolvedLocation = {
      raw: trimmed,
      label,
      city: city || undefined,
      region: region || undefined,
      country: best.country || undefined,
      countryCode,
      admin1: best.admin1 || known?.admin1 || undefined,
      admin2: best.admin2 || known?.admin2 || undefined,
      originalPlace,
      latitude: typeof best.latitude === 'number' ? best.latitude : known?.latitude,
      longitude: typeof best.longitude === 'number' ? best.longitude : known?.longitude,
      featureCode: best.feature_code,
      widened,
      widenNotes,
      widenNote: formatWidenNotesEnglish(widenNotes) || undefined,
      currency: money.currency,
      currencySymbol: money.symbol,
      source: 'geocode',
    }
    geocodeCache.set(cacheKey, { at: Date.now(), value: resolved })
    return resolved
  } catch {
    // Network failure: still resolve known cities so widen tiers stay real.
    const placeToken = normalizeCityKey(trimmed.split(',')[0] || trimmed)
    const known = KNOWN_CITY_FALLBACKS[placeToken]
    if (known) {
      const money = moneyFor(known.countryCode)
      const districtLabel = formatDistrictLabel(known.admin2, known.admin1)
      const resolved: ResolvedLocation = {
        raw: trimmed,
        label: [known.name, districtLabel || known.admin2, known.admin1, known.country]
          .filter(Boolean)
          .join(', '),
        city: known.name,
        region: known.admin1,
        country: known.country,
        countryCode: known.countryCode,
        admin1: known.admin1,
        admin2: known.admin2,
        latitude: known.latitude,
        longitude: known.longitude,
        featureCode: 'PPLA',
        currency: money.currency,
        currencySymbol: money.symbol,
        source: 'geocode',
      }
      geocodeCache.set(cacheKey, { at: Date.now(), value: resolved })
      return resolved
    }
    geocodeCache.set(cacheKey, { at: Date.now(), value: null })
    return null
  }
}

export async function suggestLocations(
  query: string,
  options: { fetchImpl?: typeof fetch; limit?: number; countryHint?: JobCountryCode } = {}
): Promise<Array<{ label: string; city?: string; region?: string; country?: string; countryCode: JobCountryCode }>> {
  const trimmed = query.replace(/\s+/g, ' ').trim()
  if (trimmed.length < 2) return []
  const fetchImpl = options.fetchImpl ?? fetch
  const limit = options.limit ?? 6
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', trimmed)
  url.searchParams.set('count', String(Math.min(16, limit * 3)))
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
    const ranked = rankGeocodeResults(results, trimmed, options.countryHint)
    // Dedupe by name + region + country so near-identical hits collapse.
    const seen = new Set<string>()
    const out: Array<{
      label: string
      city?: string
      region?: string
      country?: string
      countryCode: JobCountryCode
    }> = []
    for (const row of ranked) {
      const countryCode = countryCodeFromIso(row.country_code)
      const district = formatDistrictLabel(row.admin2, row.admin1)
      const region = district || row.admin2 || row.admin1 || ''
      const label = [row.name, region, row.country].filter(Boolean).join(', ')
      const key = [normalizeCityKey(row.name || ''), normalizeCityKey(region), normalizeCityKey(row.country || ''), countryCode]
        .join('|')
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        label,
        city: row.name,
        region: region || undefined,
        country: row.country,
        countryCode,
      })
      if (out.length >= limit) break
    }
    return out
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
    const placeToken = user.split(',')[0]?.trim() || user
    const known = KNOWN_CITY_FALLBACKS[normalizeCityKey(placeToken)]
    if (known) {
      const districtLabel = formatDistrictLabel(known.admin2, known.admin1)
      return {
        raw: user,
        label: [known.name, districtLabel || known.admin2, known.admin1, known.country]
          .filter(Boolean)
          .join(', '),
        city: known.name,
        region: known.admin1,
        country: known.country,
        countryCode: known.countryCode,
        admin1: known.admin1,
        admin2: known.admin2,
        latitude: known.latitude,
        longitude: known.longitude,
        currency: money.currency,
        currencySymbol: money.symbol,
        source: 'user',
      }
    }
    // Keep the typed city so widen still has a city step even without geocode.
    const parts = user.split(',').map((part) => part.trim()).filter(Boolean)
    const city = parts[0]
    const maybeState = parts.find((part, index) => index > 0 && !/^(india|singapore|in|sg)$/i.test(part))
    return {
      raw: user,
      label: user,
      city,
      region: maybeState,
      admin1: maybeState,
      country: code === 'IN' ? 'India' : code === 'SG' ? 'Singapore' : undefined,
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
 * Progressive widen steps: city → radius → district → state → country → remote.
 * Each step's filter keeps only that tier; aggregate picks the first that meets the floor.
 */
export function buildLocationWidenSteps(location: ResolvedLocation): LocationWidenStep[] {
  const country =
    location.country ||
    (location.countryCode === 'IN' ? 'India' : location.countryCode === 'SG' ? 'Singapore' : 'the region')
  const original = location.originalPlace || location.raw || location.city || 'here'
  const districtRaw = location.admin2
  const district = formatDistrictLabel(districtRaw, location.admin1) || districtRaw
  const state = location.admin1 || location.region
  const city = location.originalPlace || location.city
  const aliases = city ? cityAliasesFor(city) : []

  const steps: LocationWidenStep[] = []
  if (city) {
    steps.push({
      scope: 'city',
      matchLocation: city,
      allowRemote: false,
      note: null,
      label: [city, state, country].filter(Boolean).join(', '),
      cityAliases: aliases,
    })
  }
  if (typeof location.latitude === 'number' && typeof location.longitude === 'number') {
    steps.push({
      scope: 'radius',
      matchLocation: city || original,
      allowRemote: false,
      note: { type: 'no_jobs_radius', place: original, km: 80 },
      label: [city || original, state, country].filter(Boolean).join(', '),
      maxKm: 80,
      cityAliases: aliases,
    })
  }
  if (district && normalizeLoose(district) !== normalizeLoose(city || '')) {
    steps.push({
      scope: 'district',
      matchLocation: districtRaw || district,
      allowRemote: false,
      note: { type: 'no_jobs_district', place: original, scope: district },
      label: [district, state && state !== districtRaw ? state : null, country].filter(Boolean).join(', '),
    })
  }
  if (state && normalizeLoose(state) !== normalizeLoose(districtRaw || district || '')) {
    // Non-metro / village searches may take remote India roles at the state
    // step so Bengaluru ATS does not fill the floor before remote is tried.
    const metroSearch =
      /\b(?:bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|pune|chennai|kolkata|singapore)\b/i.test(
        original
      )
    steps.push({
      scope: 'state',
      matchLocation: state,
      allowRemote: location.countryCode === 'IN' && !metroSearch,
      note: { type: 'no_jobs_state', place: original, scope: state },
      label: [state, country].filter(Boolean).join(', '),
    })
  }
  steps.push({
    scope: 'country',
    matchLocation: country,
    allowRemote: false,
    note: { type: 'no_jobs_country', place: original, scope: country },
    label: country,
  })
  // Remote is last-resort only; note is applied only when kept results are actually remote.
  steps.push({
    scope: 'remote',
    matchLocation: country,
    allowRemote: true,
    note: { type: 'include_remote', place: original, scope: country },
    label: `Remote · ${country}`,
  })
  return steps
}

function normalizeLoose(value: string): string {
  return value.toLowerCase().replace(/\bdistrict\b/g, '').replace(/[^a-z0-9]+/g, '')
}

/**
 * Score how well a listing location matches the resolved search place.
 * Higher is better: same city (100) > ≤30km (90) > ≤80km (75) > region (55) > country (35) > remote (20).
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
  const city = (input.search.originalPlace || input.search.city || '').toLowerCase()
  const aliases = city ? cityAliasesFor(city) : []
  const region = (input.search.admin1 || input.search.region || '').toLowerCase()
  const country = (input.search.country || '').toLowerCase()

  if (city && aliases.some((alias) => place.includes(alias))) return 100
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
    if (km <= 30) return 90
    if (km <= 80) return 75
    if (km <= 200) return 50
  }
  if (region && (place.includes(region) || listingMatchesState(input.listingLocation || '', region))) return 55
  if (country && place.includes(country)) return 35
  if (input.search.countryCode === 'SG' && (/\bsingapore\b|\bsg\b/i.test(place) || SG_NEIGHBOURHOOD_RE.test(place))) {
    return 90
  }
  const listingCountry = countryCodeFromText(place)
  if (listingCountry !== 'OTHER' && listingCountry === input.search.countryCode) return 40
  if (input.search.countryCode === 'IN' && /\bindia\b/i.test(place)) return 30
  return 0
}

/** Exported for aggregate listing geocode distance notes. */
export function distanceBetweenKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  return haversineKm(a.latitude, a.longitude, b.latitude, b.longitude)
}

export function clearGeocodeCache(): void {
  geocodeCache.clear()
}

export { featureIsLocality }
