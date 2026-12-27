/**
 * City aliases, location normalization, and tiered location matching
 * for progressive widen (city → radius → district → state → country → remote).
 */

/** Canonical city → aliases (including the canonical form). */
export const CITY_ALIASES: Record<string, string[]> = {
  bengaluru: ['bengaluru', 'bangalore', 'blr'],
  mumbai: ['mumbai', 'bombay'],
  delhi: ['delhi', 'new delhi', 'ncr'],
  gurugram: ['gurugram', 'gurgaon'],
  chennai: ['chennai', 'madras'],
  kolkata: ['kolkata', 'calcutta'],
  hyderabad: ['hyderabad', 'hyd'],
  pune: ['pune', 'poona'],
  thiruvananthapuram: ['thiruvananthapuram', 'trivandrum'],
  mangaluru: ['mangaluru', 'mangalore'],
  mysuru: ['mysuru', 'mysore'],
  vadodara: ['vadodara', 'baroda'],
  kochi: ['kochi', 'cochin'],
  varanasi: ['varanasi', 'banaras', 'benaras'],
  singapore: [
    'singapore',
    'sg',
    'jurong',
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
    'paya lebar',
    'toa payoh',
    'bishan',
    'hougang',
    'sengkang',
    'punggol',
    'pasir ris',
    'buona vista',
    'science park',
    'changi business park',
  ],
  'kuala lumpur': ['kuala lumpur', 'kl', 'petaling jaya', 'bangsar', 'mont kiara', 'cheras', 'ampang'],
  'george town': ['george town', 'penang', 'pulau pinang', 'bayan lepas'],
  'johor bahru': ['johor bahru', 'johor', 'iskandar', 'jb'],
  'petaling jaya': ['petaling jaya', 'pj', 'damansara', 'sunway'],
  'shah alam': ['shah alam'],
  'subang jaya': ['subang jaya', 'subang', 'usj'],
  cyberjaya: ['cyberjaya'],
  putrajaya: ['putrajaya'],
  jakarta: ['jakarta', 'dki jakarta'],
  bandung: ['bandung'],
  surabaya: ['surabaya'],
  denpasar: ['denpasar', 'bali'],
  medan: ['medan'],
  yogyakarta: ['yogyakarta', 'jogja'],
  manila: ['manila', 'metro manila'],
  makati: ['makati'],
  taguig: ['taguig', 'bgc', 'bonifacio'],
  bangkok: ['bangkok', 'krung thep'],
  'ho chi minh city': ['ho chi minh city', 'ho chi minh', 'saigon', 'hcmc'],
  hanoi: ['hanoi', 'ha noi'],
}

/** Seed / ATS slug → display company name. */
export const ATS_COMPANY_DISPLAY: Record<string, string> = {
  razorpaysoftwareprivatelimited: 'Razorpay',
  razorpay: 'Razorpay',
  jpmorganchase: 'JPMorgan Chase',
  'jpmorgan chase': 'JPMorgan Chase',
  'jpmorgan chase bank n.a': 'JPMorgan Chase',
  'jpmorgan chase bank na': 'JPMorgan Chase',
  jobster: 'Jobster',
  'jobster private': 'Jobster',
  jobsterprivate: 'Jobster',
  jobsterprivatelimited: 'Jobster',
  zscaler: 'Zscaler',
  twilio: 'Twilio',
  'twilio back': 'Twilio',
  'zscaler back': 'Zscaler',
  gitlab: 'GitLab',
  'git lab': 'GitLab',
  stripe: 'Stripe',
  'stripe. we': 'Stripe',
  databricks: 'Databricks',
  mongodb: 'MongoDB',
  freshworks: 'Freshworks',
  boschgroup: 'Bosch',
  'bosch group': 'Bosch',
  robertbosch: 'Robert Bosch',
  paytm: 'Paytm',
  meesho: 'Meesho',
  cred: 'CRED',
  groww: 'Groww',
  mindtickle: 'Mindtickle',
  unacademy: 'Unacademy',
  upstox: 'Upstox',
  genpactindia: 'Genpact',
  genpact: 'Genpact',
  squarepointcapital: 'Squarepoint Capital',
  govtech: 'GovTech',
  'gov tech': 'GovTech',
  'govtech singapore': 'GovTech',
  csit: 'CSIT',
  okta: 'Okta',
  elastic: 'Elastic',
  datadog: 'Datadog',
  anthropic: 'Anthropic',
  coinbase: 'Coinbase',
  figma: 'Figma',
  airbnb: 'Airbnb',
  duolingo: 'Duolingo',
  fivetran: 'Fivetran',
  mixpanel: 'Mixpanel',
  roblox: 'Roblox',
  adyen: 'Adyen',
  newrelic: 'New Relic',
  bitwarden: 'Bitwarden',
  pingidentity: 'Ping Identity',
  launchdarkly: 'LaunchDarkly',
  openai: 'OpenAI',
  notion: 'Notion',
  anyscale: 'Anyscale',
  vultr: 'Vultr',
  temporal: 'Temporal',
  wise: 'Wise',
  cloudflare: 'Cloudflare',
}

const DEPARTMENT_AS_COMPANY =
  /^(?:product(?:\s+management)?|engineering|marketing|sales|finance|operations|design|human resources|hr|it|software(?:\s+engineering)?|data(?:\s+science)?)$/i

export function normalizeCityKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** All alias strings for a place name (including itself). */
export function cityAliasesFor(place: string): string[] {
  const key = normalizeCityKey(place)
  if (!key) return []
  for (const [canonical, aliases] of Object.entries(CITY_ALIASES)) {
    if (aliases.includes(key) || key.includes(canonical)) {
      return [...new Set([canonical, ...aliases])]
    }
  }
  return [key]
}

export function listingMatchesCity(listingLocation: string, city: string): boolean {
  const hay = normalizeCityKey(listingLocation)
  if (!hay || !city) return false
  const aliases = cityAliasesFor(city)
  return aliases.some((alias) => {
    if (alias.length < 3) return new RegExp(`\\b${alias}\\b`, 'i').test(hay)
    return hay.includes(alias)
  })
}

/** Clean "bangalore, , India" → "Bengaluru, India". */
export function normalizeListingLocation(raw: string): string {
  let text = String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/^,\s*|\s*,$/g, '')
    .trim()
  if (!text) return ''

  // Expand common aliases in the first token.
  text = text.replace(
    /\b(bangalore|bombay|gurgaon|madras|calcutta|poona|trivandrum|mangalore|mysore|cochin)\b/gi,
    (match) => {
      const key = match.toLowerCase()
      const map: Record<string, string> = {
        bangalore: 'Bengaluru',
        bombay: 'Mumbai',
        gurgaon: 'Gurugram',
        madras: 'Chennai',
        calcutta: 'Kolkata',
        poona: 'Pune',
        trivandrum: 'Thiruvananthapuram',
        mangalore: 'Mangaluru',
        mysore: 'Mysuru',
        cochin: 'Kochi',
      }
      return map[key] || match
    }
  )

  // Country code → name
  text = text.replace(/,\s*in\s*$/i, ', India').replace(/,\s*sgp?\s*$/i, ', Singapore')

  // Drop empty segments again after rewrites
  text = text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ')

  return text
}

export function displayCompanyName(raw: string | null | undefined): string {
  const trimmed = String(raw || '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  if (DEPARTMENT_AS_COMPANY.test(trimmed)) return ''
  const key = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const spaced = trimmed.toLowerCase()
  if (ATS_COMPANY_DISPLAY[spaced]) return ATS_COMPANY_DISPLAY[spaced]
  if (ATS_COMPANY_DISPLAY[key]) return ATS_COMPANY_DISPLAY[key]
  // Strip trailing " Back" scrape artifact ("Zscaler Back" / "Ping Identity Back")
  const withoutBack = trimmed.replace(/\s+Back$/i, '').trim()
  if (withoutBack !== trimmed) {
    const again = displayCompanyName(withoutBack)
    if (again) return again
  }
  // Product blurb leftovers: "Okta Identity Governance. See"
  const withoutSee = trimmed.replace(/\.\s*See\b.*$/i, '').replace(/\s+Identity Governance\b.*$/i, '').trim()
  if (withoutSee !== trimmed && withoutSee.length >= 2) {
    const again = displayCompanyName(withoutSee)
    if (again) return again
  }
  // "Git Lab" → GitLab
  if (/^git\s+lab$/i.test(trimmed)) return 'GitLab'
  // Slug-like all-lowercase compound
  if (/^[a-z0-9]{8,}$/i.test(trimmed) && ATS_COMPANY_DISPLAY[trimmed.toLowerCase()]) {
    return ATS_COMPANY_DISPLAY[trimmed.toLowerCase()]
  }
  return formatPublicCompanyName(trimmed)
}

const SG_LEGAL_SUFFIX =
  /\s*(?:,?\s*)?(?:pte\.?\s*ltd\.?|private\s+limited|pvt\.?\s*ltd\.?|ltd\.?|llc\.?|inc\.?|llp\.?)\s*$/i

/**
 * Title-case shouting Singapore-style employers and strip legal suffixes for cards
 * ("NTT SINGAPORE PTE. LTD." → "Ntt Singapore").
 */
export function formatPublicCompanyName(raw: string): string {
  let value = String(raw || '').replace(/\s+/g, ' ').trim()
  if (!value) return ''
  value = value.replace(SG_LEGAL_SUFFIX, '').replace(/[.,\s]+$/g, '').trim() || value
  const letters = value.replace(/[^A-Za-z]/g, '')
  const mostlyUpper = letters.length >= 3 && letters === letters.toUpperCase()
  if (!mostlyUpper && !/\bPTE\.?\s*LTD\b/i.test(raw)) {
    // Still strip suffix even when casing is fine.
    return value.replace(SG_LEGAL_SUFFIX, '').replace(/[.,\s]+$/g, '').trim() || value
  }
  const small = new Set(['of', 'and', 'the', 'for', 'to', 'in', 'at', 'on'])
  return value
    .split(/\s+/)
    .map((word, index) => {
      const clean = word.replace(/[^A-Za-z0-9&.-]/g, '')
      if (!clean) return word
      if (/^(?:ai|ui|ux|it|hr|sde|ml|qa|ntt|ibm|aws)$/i.test(clean)) return clean.toUpperCase()
      if (clean.length <= 3 && /^[A-Z0-9]+$/.test(clean)) return clean.toUpperCase()
      const lower = clean.toLowerCase()
      if (index > 0 && small.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

/** Format admin2 for UI: avoid reading as a Bengaluru neighbourhood. */
export function formatDistrictLabel(admin2: string | undefined | null, admin1?: string | null): string {
  if (!admin2) return ''
  const name = admin2.trim()
  if (!name) return ''
  // Already says district
  if (/\bdistrict\b/i.test(name)) return name
  // Vijayanagar (Bengaluru ward) vs Vijayanagara (district) — prefer district wording
  if (/^vijayanagar(a)?$/i.test(name)) return 'Vijayanagara district'
  if (/urban|municipal|corporation|taluk|tehsil/i.test(name)) return name
  // Indian ADM2 names that are districts
  if (admin1 && /\b(karnataka|tamil nadu|maharashtra|kerala|telangana|andhra|gujarat|rajasthan|haryana|punjab|odisha|bihar|assam|west bengal|uttar pradesh|madhya pradesh)\b/i.test(admin1)) {
    if (!/^(bengaluru|bangalore|mumbai|chennai|hyderabad|delhi|pune|kolkata)\b/i.test(name)) {
      return `${name} district`
    }
  }
  return name
}

export function listingMatchesDistrict(listingLocation: string, district: string): boolean {
  const hay = normalizeCityKey(listingLocation)
  const needle = normalizeCityKey(district.replace(/\bdistrict\b/gi, ''))
  if (!hay || !needle) return false
  return hay.includes(needle) || hay.includes(normalizeCityKey(district))
}

/** Major cities → state/region for listings that omit the state name. */
export const CITY_TO_STATE: Record<string, string> = {
  bengaluru: 'karnataka',
  bangalore: 'karnataka',
  mysuru: 'karnataka',
  mysore: 'karnataka',
  mangaluru: 'karnataka',
  hubli: 'karnataka',
  // Note: do not map "hosur" — "Hosur Road, Bengaluru" is a Bengaluru address.
  chennai: 'tamil nadu',
  madras: 'tamil nadu',
  coimbatore: 'tamil nadu',
  madurai: 'tamil nadu',
  tiruppur: 'tamil nadu',
  erode: 'tamil nadu',
  salem: 'tamil nadu',
  trichy: 'tamil nadu',
  tiruchirappalli: 'tamil nadu',
  mumbai: 'maharashtra',
  bombay: 'maharashtra',
  pune: 'maharashtra',
  nagpur: 'maharashtra',
  hyderabad: 'telangana',
  warangal: 'telangana',
  delhi: 'delhi',
  noida: 'uttar pradesh',
  gurugram: 'haryana',
  gurgaon: 'haryana',
  kolkata: 'west bengal',
  calcutta: 'west bengal',
  ahmedabad: 'gujarat',
  jaipur: 'rajasthan',
  kochi: 'kerala',
  cochin: 'kerala',
  thiruvananthapuram: 'kerala',
  bhubaneswar: 'odisha',
  chandigarh: 'chandigarh',
  lucknow: 'uttar pradesh',
  indore: 'madhya pradesh',
  'kuala lumpur': 'kuala lumpur',
  'petaling jaya': 'selangor',
  'shah alam': 'selangor',
  'subang jaya': 'selangor',
  cyberjaya: 'selangor',
  putrajaya: 'putrajaya',
  'george town': 'penang',
  penang: 'penang',
  'johor bahru': 'johor',
  jakarta: 'jakarta',
  bandung: 'west java',
  surabaya: 'east java',
  denpasar: 'bali',
  bali: 'bali',
  medan: 'north sumatra',
  yogyakarta: 'yogyakarta',
  manila: 'metro manila',
  makati: 'metro manila',
  taguig: 'metro manila',
  bangkok: 'bangkok',
  'ho chi minh city': 'ho chi minh',
  hanoi: 'hanoi',
  thane: 'maharashtra',
  'navi mumbai': 'maharashtra',
  nashik: 'maharashtra',
  visakhapatnam: 'andhra pradesh',
  vijayawada: 'andhra pradesh',
  kozhikode: 'kerala',
  thrissur: 'kerala',
  vadodara: 'gujarat',
  surat: 'gujarat',
}

export function listingMatchesState(listingLocation: string, state: string): boolean {
  const hay = normalizeCityKey(listingLocation)
  const needle = normalizeCityKey(state)
  if (!hay || !needle) return false
  if (hay.includes(needle)) return true
  // "Chennai, India" should match Tamil Nadu even when the state is omitted.
  for (const [city, mappedState] of Object.entries(CITY_TO_STATE)) {
    const mapped = normalizeCityKey(mappedState)
    if (mapped !== needle && !mapped.includes(needle) && !needle.includes(mapped)) continue
    if (hay.includes(city)) return true
  }
  return false
}

export function extractListingCityHint(listingLocation: string): string {
  const cleaned = normalizeListingLocation(listingLocation)
  if (!cleaned || /^remote$/i.test(cleaned)) return ''
  const first = cleaned.split(',')[0]?.trim() || ''
  // Drop country-only
  if (/^(india|singapore|remote|worldwide|global|anywhere)$/i.test(first)) return ''
  return first
}

export type LocationTierScope = 'city' | 'radius' | 'district' | 'state' | 'country' | 'remote'

export interface LocationFitSearch {
  city?: string
  region?: string
  country?: string
  countryCode?: string
  admin1?: string
  admin2?: string
  originalPlace?: string
  latitude?: number
  longitude?: number
}

export interface LocationFitOptions {
  allowRemote?: boolean
  scope?: LocationTierScope
  /** Search city aliases for city-tier matching. */
  cityAliases?: string[]
  /** Max km for radius scope (requires listingCoords + search lat/lon). */
  maxKm?: number
  search?: LocationFitSearch
  listingCoords?: { latitude: number; longitude: number } | null
}

function countryCodeFromText(value: string | undefined | null): string {
  const text = (value || '').trim().toLowerCase()
  if (!text) return 'OTHER'
  if (
    /^(sg|singapore)$/i.test(text) ||
    /\bsingapore\b|\bsg\b/.test(text) ||
    /\b(?:jurong|tampines|woodlands|bedok|yishun|ang mo kio|clementi|one[\s-]?north|changi|raffles place|marina bay|orchard|paya lebar|toa payoh|bishan|hougang|sengkang|punggol|pasir ris|buona vista|science park)\b/.test(
      text
    )
  ) {
    return 'SG'
  }
  if (
    /^(my|malaysia)$/i.test(text) ||
    /\b(?:malaysia|kuala\s*lumpur|penang|johor|selangor|cyberjaya|putrajaya|petaling\s*jaya|shah\s*alam|subang|george\s*town)\b/.test(
      text
    )
  ) {
    return 'MY'
  }
  if (
    /^(id|indonesia)$/i.test(text) ||
    /\b(?:indonesia|jakarta|bandung|surabaya|medan|semarang|yogyakarta|denpasar|bali)\b/.test(text)
  ) {
    return 'ID'
  }
  if (/^(ph|philippines)$/i.test(text) || /\b(?:philippines|manila|makati|taguig|cebu|quezon)\b/.test(text)) {
    return 'PH'
  }
  if (/^(th|thailand)$/i.test(text) || /\b(?:thailand|bangkok|chiang\s*mai|phuket)\b/.test(text)) return 'TH'
  if (
    /^(vn|vietnam)$/i.test(text) ||
    /\b(?:vietnam|ho\s*chi\s*minh|saigon|hanoi|da\s*nang)\b/.test(text)
  ) {
    return 'VN'
  }
  if (
    /^(in|india)$/i.test(text) ||
    /\b(india|bharat|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|coimbatore|mysuru|mysore|hosahalli|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|thane|nashik|surat|vadodara)\b/.test(
      text
    )
  ) {
    return 'IN'
  }
  return 'OTHER'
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
 * Tiered location fit. Unlike the old same-country keep, each scope only
 * accepts listings that belong to that tier.
 */
export function listingFitsLocationTier(input: {
  listingLocation: string
  verifiedRemote?: boolean
  wanted: string
  options?: LocationFitOptions
}): boolean {
  const options = input.options || {}
  const scope = options.scope || 'country'
  const place = normalizeListingLocation(input.listingLocation)
  const wanted = input.wanted.trim()
  const search = options.search
  const sgWanted =
    /\bsingapore\b|\bsg\b/i.test(wanted) ||
    search?.countryCode === 'SG' ||
    countryCodeFromText(wanted) === 'SG'
  const wantedCountry = search?.countryCode || countryCodeFromText(wanted)

  const isRemote =
    input.verifiedRemote ||
    /^remote$/i.test(place) ||
    /\bremote\b/i.test(place)

  if (isRemote) {
    if (!options.allowRemote && scope !== 'remote') return false
    if (scope === 'remote' || options.allowRemote) {
      if (wantedCountry === 'IN') {
        return (
          !place ||
          /^(remote|worldwide|anywhere|global)$/i.test(place) ||
          /\bindia\b|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|karnataka|asia|apac/i.test(
            place
          )
        )
      }
      if (wantedCountry === 'SG' || sgWanted) {
        return /\bsingapore\b|\bsg\b|asia|apac|worldwide|anywhere|global/i.test(place) || !place
      }
      if (wantedCountry === 'MY' || wantedCountry === 'ID' || wantedCountry === 'PH' || wantedCountry === 'TH' || wantedCountry === 'VN') {
        const listingCountry = countryCodeFromText(place)
        return (
          !place ||
          /^(remote|worldwide|anywhere|global)$/i.test(place) ||
          listingCountry === wantedCountry ||
          /\basia\b|\bapac\b|southeast asia|south east asia/i.test(place)
        )
      }
      if (wantedCountry === 'GB') {
        return (
          !place ||
          /^(remote|worldwide|anywhere|global)$/i.test(place) ||
          /\b(?:uk|united kingdom|london|england|scotland|wales|europe|emea)\b/i.test(place)
        )
      }
      if (wantedCountry === 'US') {
        return (
          !place ||
          /^(remote|worldwide|anywhere|global)$/i.test(place) ||
          /\b(?:us|usa|united states|america)\b/i.test(place)
        )
      }
      return true
    }
    return false
  }

  if (!place || /^see listing$/i.test(place)) {
    // Empty place: only keep at country+ scopes for ATS ambiguity, never at city/radius.
    return scope === 'country' || scope === 'remote'
  }

  if (sgWanted && scope !== 'remote') {
    return /\bsingapore\b|\bsg\b/i.test(place)
  }

  const aliases =
    options.cityAliases && options.cityAliases.length > 0
      ? options.cityAliases
      : cityAliasesFor(search?.originalPlace || search?.city || wanted)

  switch (scope) {
    case 'city': {
      const city = search?.originalPlace || search?.city || wanted.split(',')[0] || wanted
      if (listingMatchesCity(place, city)) return true
      return aliases.some((alias) => listingMatchesCity(place, alias))
    }
    case 'radius': {
      const maxKm = options.maxKm ?? 80
      if (
        options.listingCoords &&
        typeof search?.latitude === 'number' &&
        typeof search?.longitude === 'number'
      ) {
        const km = haversineKm(
          search.latitude,
          search.longitude,
          options.listingCoords.latitude,
          options.listingCoords.longitude
        )
        return km <= maxKm
      }
      // Without coords, do not pretend radius matched — fall through as miss.
      return false
    }
    case 'district': {
      const district = search?.admin2 || ''
      if (district && listingMatchesDistrict(place, district)) return true
      // Also accept city aliases when district geocode failed
      const city = search?.originalPlace || search?.city || ''
      return city ? listingMatchesCity(place, city) : false
    }
    case 'state': {
      const state = search?.admin1 || search?.region || ''
      if (state && listingMatchesState(place, state)) return true
      return false
    }
    case 'country': {
      const placeCountry = countryCodeFromText(place)
      if (wantedCountry !== 'OTHER' && placeCountry === wantedCountry) return true
      if (wantedCountry === 'IN' && /\bindia\b/i.test(place)) return true
      if ((wantedCountry === 'SG' || sgWanted) && /\bsingapore\b|\bsg\b/i.test(place)) return true
      if (
        (wantedCountry === 'MY' ||
          wantedCountry === 'ID' ||
          wantedCountry === 'PH' ||
          wantedCountry === 'TH' ||
          wantedCountry === 'VN') &&
        countryCodeFromText(place) === wantedCountry
      ) {
        return true
      }
      return false
    }
    case 'remote':
      return false
    default:
      return false
  }
}

export function distanceKm(
  search: LocationFitSearch,
  coords: { latitude: number; longitude: number } | null | undefined
): number | null {
  if (
    !coords ||
    typeof search.latitude !== 'number' ||
    typeof search.longitude !== 'number'
  ) {
    return null
  }
  return haversineKm(search.latitude, search.longitude, coords.latitude, coords.longitude)
}

/** Pick a structured nearest-city note for radius widen. */
export function nearestPlaceNote(
  original: string,
  listings: Array<{ location: string; km?: number | null }>
): import('./widen-note').JobWidenNote {
  const withKm = listings
    .map((row) => ({
      city: extractListingCityHint(row.location),
      km: row.km,
    }))
    .filter((row) => row.city && row.km != null && row.km > 0)
    .sort((a, b) => (a.km || 0) - (b.km || 0))
  const best = withKm[0]
  if (best && best.km != null && best.city) {
    return {
      type: 'nearest_km',
      place: original,
      scope: best.city,
      km: Math.round(best.km),
    }
  }
  const anyCity = extractListingCityHint(listings[0]?.location || '')
  if (anyCity) {
    return { type: 'nearby_around', place: original, scope: anyCity }
  }
  return { type: 'nearby_generic', place: original }
}
