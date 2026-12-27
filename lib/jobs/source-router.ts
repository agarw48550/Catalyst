/**
 * Pick job boards from the search field and location so each query hits
 * relevant sources instead of every feed.
 */

import type { JobCountryCode, ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import { wantsRemoteSearch } from './listing-extract'

export type JobCategory =
  | 'tech'
  | 'ai'
  | 'marketing'
  | 'government'
  | 'healthcare'
  | 'finance'
  | 'design'
  | 'general'

export type RoutedJobSource =
  | 'remotive'
  | 'himalayas'
  | 'arbeitnow'
  | 'remoteok'
  | 'devitjobs'
  | 'aijobs'
  | 'aidevjobs'
  | 'adzuna'
  | 'jooble'
  | 'jobicy'
  | 'reed'
  | 'findwork'
  | 'usajobs'
  | 'careerjet'
  | 'jobs2careers'

export interface JobSourceEnv {
  adzunaAppId: string
  adzunaApiKey: string
  joobleApiKey: string
  joobleApiKeys: Partial<Record<string, string>>
  reedApiKey: string
  findworkApiKey: string
  usajobsApiKey: string
  usajobsUserAgent: string
  careerjetApiKey: string
  jobs2careersId: string
  jobs2careersPass: string
}

export interface SourceRouteInput {
  poll: JobPoll
  location: Pick<ResolvedLocation, 'countryCode' | 'city' | 'label' | 'country'>
  env?: Partial<JobSourceEnv>
}

const TECH =
  /\b(?:software|developer|engineer|engineering|devops|sre|frontend|backend|full[\s-]?stack|programmer|coding|python|javascript|java\b|golang|react|node\.?js|data\s+scien|machine\s+learning|\bml\b|mlops|ai\b|artificial intelligence|cyber|security engineer|cloud|sde|swe|intern(?:ship)?\s+software)\b/i
const AI =
  /\b(?:machine\s+learning|\bml\b|mlops|artificial intelligence|\bai\b|llm|deep learning|nlp|computer vision|data scien)\b/i
const MARKETING =
  /\b(?:marketing|brand|seo|sem|content(?:\s+market)?|social media|growth(?:\s+market)?|communications?|copywrit|digital marketing|performance marketing)\b/i
const GOVERNMENT =
  /\b(?:government|govt|civil service|federal|public sector|usajobs|ministry|municipal|civil servant|public administration)\b/i
const HEALTHCARE =
  /\b(?:nurse|nursing|doctor|physician|medical|healthcare|hospital|clinic|pharma)\b/i
const FINANCE =
  /\b(?:finance|accountant|accounting|audit|banking|investment|analyst finance)\b/i
const DESIGN = /\b(?:designer|design|ux|ui\/ux|product design|graphic)\b/i

const EU_HINT =
  /\b(?:germany|berlin|munich|hamburg|france|paris|netherlands|amsterdam|spain|madrid|italy|rome|ireland|dublin|sweden|stockholm|poland|warsaw|austria|vienna|belgium|brussels|portugal|lisbon|denmark|copenhagen|finland|helsinki|switzerland|zurich|europe|\beu\b)\b/i

export function classifyJobCategory(field: string): JobCategory {
  const value = (field || '').trim()
  if (!value) return 'general'
  if (GOVERNMENT.test(value)) return 'government'
  if (AI.test(value)) return 'ai'
  if (TECH.test(value)) return 'tech'
  if (MARKETING.test(value)) return 'marketing'
  if (HEALTHCARE.test(value)) return 'healthcare'
  if (FINANCE.test(value)) return 'finance'
  if (DESIGN.test(value)) return 'design'
  return 'general'
}

export function jobSourceEnvFromProcess(env: NodeJS.ProcessEnv = process.env): JobSourceEnv {
  return {
    adzunaAppId: env.ADZUNA_APP_ID?.trim() || '',
    adzunaApiKey: env.ADZUNA_API_KEY?.trim() || '',
    joobleApiKey: env.JOOBLE_API_KEY?.trim() || '',
    joobleApiKeys: {
      sg: env.JOOBLE_API_KEY_SG?.trim() || '',
      my: env.JOOBLE_API_KEY_MY?.trim() || '',
      id: env.JOOBLE_API_KEY_ID?.trim() || '',
      ph: env.JOOBLE_API_KEY_PH?.trim() || '',
      in: env.JOOBLE_API_KEY_IN?.trim() || '',
      th: env.JOOBLE_API_KEY_TH?.trim() || '',
      vn: env.JOOBLE_API_KEY_VN?.trim() || '',
    },
    reedApiKey: env.REED_API_KEY?.trim() || '',
    findworkApiKey: env.FINDWORK_API_KEY?.trim() || '',
    usajobsApiKey: env.USAJOBS_API_KEY?.trim() || '',
    usajobsUserAgent: env.USAJOBS_USER_AGENT?.trim() || '',
    careerjetApiKey: env.CAREERJET_API_KEY?.trim() || '',
    jobs2careersId: env.JOBS2CAREERS_ID?.trim() || '',
    jobs2careersPass: env.JOBS2CAREERS_PASS?.trim() || '',
  }
}

const ADZUNA_COUNTRIES = new Set(['SG', 'IN', 'US', 'GB', 'AU', 'CA'])

function joobleKeyForCountry(country: JobCountryCode, env: JobSourceEnv): string {
  const code = country.toLowerCase()
  const specific = env.joobleApiKeys?.[code]?.trim() || ''
  if (specific) return specific
  // The generic key only applies when it was issued for this country.
  // jooble.org keys are US-only; other countries need JOOBLE_API_KEY_XX.
  if (country === 'US' || country === 'OTHER') return env.joobleApiKey
  return ''
}

function keyedReady(source: RoutedJobSource, env: JobSourceEnv, country: JobCountryCode): boolean {
  if (source === 'adzuna') {
    return Boolean(env.adzunaAppId && env.adzunaApiKey) && (country === 'OTHER' || ADZUNA_COUNTRIES.has(country))
  }
  if (source === 'jooble') return Boolean(joobleKeyForCountry(country, env) || (country === 'OTHER' && env.joobleApiKey))
  if (source === 'reed') return Boolean(env.reedApiKey)
  if (source === 'findwork') return Boolean(env.findworkApiKey)
  if (source === 'usajobs') return Boolean(env.usajobsApiKey && env.usajobsUserAgent)
  if (source === 'careerjet') return Boolean(env.careerjetApiKey)
  if (source === 'jobs2careers') return Boolean(env.jobs2careersId && env.jobs2careersPass)
  return true
}

function isRemoteFriendly(poll: JobPoll): boolean {
  return (
    wantsRemoteSearch(poll) ||
    poll.workplace === 'remote' ||
    poll.workplace === 'any' ||
    !poll.workplace
  )
}

function isEuropeSearch(location: SourceRouteInput['location']): boolean {
  if (location.countryCode === 'GB') return true
  const hay = `${location.label || ''} ${location.city || ''} ${location.country || ''}`
  return EU_HINT.test(hay)
}

function wantsTechBoards(category: JobCategory): boolean {
  return category === 'tech' || category === 'ai' || category === 'design'
}

/**
 * Sources that should run for this profile. Keyed boards stay in the list only
 * when their env vars are present; callers skip missing keys without throwing.
 */
export function selectJobSources(input: SourceRouteInput): RoutedJobSource[] {
  const env = { ...jobSourceEnvFromProcess(), ...(input.env || {}) }
  const category = classifyJobCategory(input.poll.field)
  const country = input.location.countryCode
  const remote = isRemoteFriendly(input.poll)
  const tech = wantsTechBoards(category)
  const selected: RoutedJobSource[] = []

  const add = (source: RoutedJobSource) => {
    if (!selected.includes(source) && keyedReady(source, env, country)) selected.push(source)
  }

  // Broad aggregators: useful in every country when a key exists.
  add('adzuna')
  add('jooble')
  add('careerjet')

  if (remote) {
    add('jobicy')
    add('remotive')
    add('himalayas')
    add('remoteok')
  }

  if (tech && remote) {
    add('himalayas')
    add('remoteok')
  }

  if (country === 'GB' || isEuropeSearch(input.location) || remote) {
    add('arbeitnow')
  }

  if (country === 'GB' && tech) add('devitjobs')
  if (country === 'GB') add('reed')

  if (category === 'ai' || /\b(?:ai|machine learning|llm)\b/i.test(input.poll.field)) {
    add('aijobs')
    add('aidevjobs')
  } else if (tech) {
    add('aijobs')
  }

  if (tech) add('findwork')

  if (country === 'US') {
    add('jobs2careers')
    if (category === 'government') add('usajobs')
  }

  return selected
}

export function sourceAppliesToCountry(source: RoutedJobSource, country: JobCountryCode): boolean {
  if (source === 'reed' || source === 'devitjobs') return country === 'GB'
  if (source === 'usajobs' || source === 'jobs2careers') return country === 'US'
  return true
}

/** Sign-up links for keyed boards Ayaan can enable later. */
export const KEYED_JOB_SOURCE_SIGNUPS: Array<{
  source: RoutedJobSource
  env: string[]
  signup: string
  notes: string
}> = [
  {
    source: 'adzuna',
    env: ['ADZUNA_APP_ID', 'ADZUNA_API_KEY'],
    signup: 'https://developer.adzuna.com/',
    notes: 'Free developer key. Covers SG, GB, IN, US and other Adzuna countries.',
  },
  {
    source: 'jooble',
    env: [
      'JOOBLE_API_KEY',
      'JOOBLE_API_KEY_SG',
      'JOOBLE_API_KEY_MY',
      'JOOBLE_API_KEY_ID',
      'JOOBLE_API_KEY_PH',
      'JOOBLE_API_KEY_IN',
      'JOOBLE_API_KEY_TH',
      'JOOBLE_API_KEY_VN',
    ],
    signup: 'https://sg.jooble.org/api/about',
    notes:
      'Each Jooble country site issues its own key. Request SG, MY, ID, PH, IN, TH, and VN keys from that country subdomain. JOOBLE_API_KEY is used only for the US site unless JOOBLE_API_URL points at another country host.',
  },
  {
    source: 'reed',
    env: ['REED_API_KEY'],
    signup: 'https://www.reed.co.uk/developers/jobseeker',
    notes: 'UK listings. HTTP Basic with the key as username.',
  },
  {
    source: 'findwork',
    env: ['FINDWORK_API_KEY'],
    signup: 'https://findwork.dev/developers/',
    notes: 'Tech board. Send Authorization: Token <key>. Docs currently redirect to sign-in.',
  },
  {
    source: 'usajobs',
    env: ['USAJOBS_API_KEY', 'USAJOBS_USER_AGENT'],
    signup: 'https://developer.usajobs.gov/',
    notes: 'US government roles. User-Agent must be the email used to request the key.',
  },
  {
    source: 'careerjet',
    env: ['CAREERJET_API_KEY'],
    signup: 'https://www.careerjet.com/partners/api/',
    notes:
      'Publisher key. Careerjet also requires a declared static IP; Vercel serverless IPs are not supported.',
  },
  {
    source: 'jobs2careers',
    env: ['JOBS2CAREERS_ID', 'JOBS2CAREERS_PASS'],
    signup: 'https://docs.talroo.com/docs/guides/publisher-program/integrations/api',
    notes: 'Talroo / Jobs2Careers publisher ID and password. US-focused.',
  },
]
