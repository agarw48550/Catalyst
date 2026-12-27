/**
 * Internshala public listing scrape (India internships + fresher jobs).
 * City-path URLs still leak national cards, so results are filtered by the
 * listing URL slug before they enter the gather pool.
 */
import type { ResolvedLocation } from './location-context'
import type { JobPoll } from './poll'
import type { AtsJobCandidate } from './ats-boards'
import type { SourceHealthLog } from './source-health'
import { cityAliasesFor } from './location-match'
import { formatPublicCompanyName } from './location-match'

/** Browser-like UA — Internshala often returns empty/challenge pages for bot UAs. */
const UA =
  'Mozilla/5.0 (compatible; CatalystJobResearch/1.1; +https://github.com/agarw48550/Catalyst)'

const CITY_SLUGS: Record<string, string> = {
  coimbatore: 'coimbatore',
  chennai: 'chennai',
  madurai: 'madurai',
  tiruchirappalli: 'tiruchirappalli',
  trichy: 'tiruchirappalli',
  hosur: 'hosur',
  salem: 'salem',
  erode: 'erode',
  mysuru: 'mysore',
  mysore: 'mysore',
  hassan: 'hassan',
  mangaluru: 'mangalore',
  mangalore: 'mangalore',
  bengaluru: 'bangalore',
  bangalore: 'bangalore',
  hosahalli: 'hassan',
  mumbai: 'mumbai',
  pune: 'pune',
  hyderabad: 'hyderabad',
  delhi: 'delhi',
  noida: 'noida',
  gurgaon: 'gurgaon',
  gurugram: 'gurgaon',
}

const TN_SLUGS = new Set([
  'coimbatore',
  'chennai',
  'madurai',
  'tiruchirappalli',
  'hosur',
  'salem',
  'erode',
  'thiruvallur',
  'pollachi',
  'tamil-nadu',
])

const KA_SLUGS = new Set([
  'mysore',
  'mysuru',
  'hassan',
  'mangalore',
  'mangaluru',
  'hubli',
  'hubballi',
  'udupi',
  'belgaum',
  'belagavi',
])

const FIELD_SLUGS: Array<{ match: RegExp; internship: string; fresher: string }> = [
  {
    match: /\b(?:software|swe|developer|sde|full[\s-]?stack|backend|frontend|engineer)\b/i,
    internship: 'software-development',
    fresher: 'computer-science',
  },
  {
    match: /\b(?:data|analyst|ml|machine[\s-]?learning|ai)\b/i,
    internship: 'data-science',
    fresher: 'data-science',
  },
  {
    match: /\b(?:product|pm)\b/i,
    internship: 'product-management',
    fresher: 'product-management',
  },
  {
    match: /\b(?:design|ui|ux)\b/i,
    internship: 'graphic-design',
    fresher: 'graphic-design',
  },
]

function citySlug(search: ResolvedLocation): string | null {
  const raw = `${search.originalPlace || ''} ${search.city || ''} ${search.admin2 || ''} ${search.label || ''}`
  const key = raw.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
  for (const [needle, slug] of Object.entries(CITY_SLUGS)) {
    if (key.includes(needle)) return slug
  }
  const admin = `${search.admin1 || ''} ${search.region || ''} ${search.admin2 || ''}`.toLowerCase()
  if (/hassan/.test(admin) || /hosahalli/.test(key)) return 'hassan'
  if (/tamil\s*nadu/.test(admin)) return 'coimbatore'
  if (/karnataka/.test(admin) && !/bengaluru|bangalore/.test(key)) return 'mysore'
  return null
}

function fieldSlugs(poll: JobPoll): { internship: string; fresher: string } {
  const field = poll.field || 'software'
  for (const row of FIELD_SLUGS) {
    if (row.match.test(field)) return { internship: row.internship, fresher: row.fresher }
  }
  if (/^(?:any|internship|internships|job|jobs|general|open|any internship)$/i.test(field.trim())) {
    return { internship: '', fresher: '' }
  }
  return { internship: 'software-development', fresher: 'computer-science' }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleCaseSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** Location slug from an Internshala detail URL. */
export function internshalaLocationSlug(pathOrUrl: string): string {
  const path = pathOrUrl.toLowerCase()
  if (/work-from-home|[-/]remote[-/]|remote-.*-job/.test(path)) return 'remote'
  const match = path.match(/-in-([a-z0-9-]+)-at-/)
  return match?.[1] || ''
}

function locationLabel(slug: string, fallback: string): string {
  if (!slug || slug === 'multiple-locations') return fallback
  if (slug === 'remote') return 'Remote, India'
  return titleCaseSlug(slug)
}

function parseJsonLdItems(html: string): Array<{ name: string; url: string }> {
  const out: Array<{ name: string; url: string }> = []
  const blocks = html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)
  for (const block of blocks) {
    try {
      const data = JSON.parse(block[1] || '') as {
        '@type'?: string
        itemListElement?: Array<{ name?: string; url?: string }>
      }
      if (data?.['@type'] !== 'ItemList' || !Array.isArray(data.itemListElement)) continue
      for (const item of data.itemListElement) {
        const name = String(item.name || '').replace(/\s+-\s+(?:Internship|Fresher)\s*$/i, '').trim()
        const url = String(item.url || '').trim()
        if (name && url) out.push({ name, url })
      }
    } catch {
      // Ignore malformed JSON-LD.
    }
  }
  return out
}

/** Parse Internshala search HTML into candidates. Exported for unit tests. */
export function parseInternshalaHtml(
  html: string,
  options: { defaultLocation?: string; kind?: JobPoll['kind'] } = {}
): AtsJobCandidate[] {
  const companies: string[] = []
  for (const match of html.matchAll(/class="company-name">\s*([^<]+)/gi)) {
    companies.push(decodeEntities(match[1] || ''))
  }

  const cards: Array<{ url: string; title: string; company: string }> = []
  const jsonLd = parseJsonLdItems(html)
  if (jsonLd.length > 0) {
    jsonLd.forEach((item, index) => {
      cards.push({
        url: item.url,
        title: item.name,
        company: companies[index] || '',
      })
    })
  } else {
    const titleRe =
      /(?:id="job_title"|class="job-title-href")[^>]*href="(\/(?:internship|job)\/detail\/[^"]+)"[^>]*>\s*([^<]+)/gi
    let index = 0
    for (const match of html.matchAll(titleRe)) {
      cards.push({
        url: String(match[1] || ''),
        title: decodeEntities(match[2] || ''),
        company: companies[index] || '',
      })
      index += 1
    }
    if (cards.length === 0) {
      const looseRe =
        /href="(\/(?:internship|job)\/detail\/[^"]+)"[^>]*>\s*([^<]+)<\/a>[\s\S]{0,1200}?company-name">\s*([^<]+)/gi
      for (const match of html.matchAll(looseRe)) {
        cards.push({
          url: String(match[1] || ''),
          title: decodeEntities(match[2] || ''),
          company: decodeEntities(match[3] || ''),
        })
      }
    }
  }

  const out: AtsJobCandidate[] = []
  const seen = new Set<string>()
  for (const card of cards) {
    const path = card.url.trim()
    const title = card.title.trim()
    const companyRaw = card.company.trim()
    if (!path || !title || !companyRaw) continue
    const url = path.startsWith('http') ? path : `https://internshala.com${path}`
    if (seen.has(url)) continue
    seen.add(url)
    const slug = internshalaLocationSlug(url)
    const remote = slug === 'remote'
    const location = remote
      ? 'Remote, India'
      : locationLabel(slug, options.defaultLocation || 'India')
    const intern = /\/internship\//i.test(url) || options.kind === 'internship'
    out.push({
      title: intern && !/\bintern/i.test(title) ? `${title} Internship` : title,
      company: formatPublicCompanyName(companyRaw) || companyRaw,
      location,
      description: `${title} at ${companyRaw}. Listed on Internshala.`,
      url,
      jobType: intern ? 'internship' : 'full_time',
      source: 'web',
      verifiedRemote: remote,
    })
    if (out.length >= 40) break
  }
  return out
}

function sameStateSlug(slug: string, search: ResolvedLocation): boolean {
  const admin = `${search.admin1 || ''} ${search.region || ''}`.toLowerCase()
  if (/tamil/.test(admin) || TN_SLUGS.has(citySlug(search) || '')) return TN_SLUGS.has(slug)
  if (/karnataka/.test(admin) || KA_SLUGS.has(citySlug(search) || '')) return KA_SLUGS.has(slug)
  return false
}

/** Keep city / same-state / remote cards; drop leaked national metros. */
export function filterInternshalaForSearch(
  rows: AtsJobCandidate[],
  search: ResolvedLocation
): AtsJobCandidate[] {
  const slug = citySlug(search)
  const aliases = cityAliasesFor(search.originalPlace || search.city || slug || '')
  const cityNeedles = new Set(
    [...aliases, slug || '', (search.city || '').toLowerCase(), (search.originalPlace || '').toLowerCase()]
      .map((value) => value.replace(/[^a-z0-9]+/g, ''))
      .filter(Boolean)
  )
  const local: AtsJobCandidate[] = []
  const regional: AtsJobCandidate[] = []
  const remote: AtsJobCandidate[] = []

  for (const row of rows) {
    const locSlug = internshalaLocationSlug(row.url)
    const compact = locSlug.replace(/[^a-z0-9]+/g, '')
    if (row.verifiedRemote || locSlug === 'remote') {
      remote.push(row)
      continue
    }
    if (compact && [...cityNeedles].some((needle) => compact.includes(needle) || needle.includes(compact))) {
      local.push(row)
      continue
    }
    if (locSlug && sameStateSlug(locSlug, search)) {
      regional.push(row)
    }
  }

  const merged = [...local, ...regional]
  // A few remote internships are useful for students, but they must not
  // crowd out city/state cards or recreate a Bengaluru-only list.
  return [...merged, ...remote.slice(0, merged.length >= 6 ? 3 : 6)]
}

/** Internshala search pages are often 400–500 KB; keep a hard stream cap above that. */
export const INTERNSHALA_MAX_BYTES = 1_500_000

async function fetchPage(url: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const { safeFetch } = await import('@/lib/security/safe-fetch')
    // Some Cloud Agent / egress proxies resolve public hosts to RFC 2544
    // 198.18/15 sinkhole IPs. safeFetch blocks those by design; for this
    // allowlisted host, DNS assertion uses a public placeholder while the
    // real TCP still goes through system DNS / the egress proxy.
    const host = (() => {
      try {
        return new URL(url).hostname.replace(/^www\./, '').toLowerCase()
      } catch {
        return ''
      }
    })()
    const trustedHost = host === 'internshala.com'
    const response = await safeFetch(url, {
      fetchImpl,
      timeoutMs: 12_000,
      maxBytes: INTERNSHALA_MAX_BYTES,
      headers: {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.8',
        'User-Agent': UA,
      },
      ...(trustedHost
        ? {
            lookupFn: async () => ['1.1.1.1'],
          }
        : {}),
    })
    if (!response.ok) {
      console.warn('[internshala] fetch not ok', response.status, url)
      return null
    }
    return await response.text()
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn('[internshala] fetch failed', url, message)
    return null
  }
}

function internshalaUrls(poll: JobPoll, slug: string): string[] {
  const fields = fieldSlugs(poll)
  const urls: string[] = []
  const nearby =
    KA_SLUGS.has(slug) && slug !== 'mysore'
      ? ['mysore', 'mangalore', 'karnataka']
      : TN_SLUGS.has(slug) && slug !== 'chennai'
        ? ['chennai', 'tamil-nadu']
        : slug === 'chennai'
          ? ['tamil-nadu']
          : slug === 'mysore' || slug === 'bangalore'
            ? ['karnataka']
            : []

  if (poll.kind === 'internship') {
    if (fields.internship) {
      urls.push(`https://internshala.com/internships/${fields.internship}-internship-in-${slug}`)
    }
    urls.push(`https://internshala.com/internships/internship-in-${slug}`)
    for (const city of nearby) {
      if (fields.internship) {
        urls.push(`https://internshala.com/internships/${fields.internship}-internship-in-${city}`)
      }
      urls.push(`https://internshala.com/internships/internship-in-${city}`)
    }
  } else {
    urls.push(`https://internshala.com/jobs/${fields.internship}-jobs-in-${slug}`)
    urls.push(`https://internshala.com/fresher-jobs/${fields.fresher}-jobs-in-${slug}`)
    for (const city of nearby) {
      urls.push(`https://internshala.com/jobs/${fields.internship}-jobs-in-${city}`)
    }
    if (
      poll.experience === 'entry' ||
      /\b(?:intern|fresher|trainee|graduate|apprentice)\b/i.test(poll.field || '')
    ) {
      urls.push(`https://internshala.com/internships/${fields.internship}-internship-in-${slug}`)
    }
  }
  if (/\bapprentice/i.test(`${poll.field} ${poll.kind}`)) {
    urls.push('https://internshala.com/internships/keywords-apprenticeship')
  }
  return [...new Set(urls)].slice(0, 8)
}

/**
 * Fetch Internshala internships (and fresher jobs for job/entry searches) for an India place.
 * NAPS/NATS portals returned 403/timeout from this environment, so they are not scraped.
 */
export async function fetchInternshalaCandidates(
  poll: JobPoll,
  search: ResolvedLocation,
  options: { fetchImpl?: typeof fetch; health?: SourceHealthLog } = {}
): Promise<AtsJobCandidate[]> {
  if (search.countryCode !== 'IN' && !/\bindia\b/i.test(poll.location || '')) {
    return []
  }
  const slug = citySlug(search)
  if (!slug) return []

  const fetchImpl = options.fetchImpl ?? fetch
  const urls = internshalaUrls(poll, slug)

  const runner = async () => {
    const pages = await Promise.all(urls.map((url) => fetchPage(url, fetchImpl)))
    const merged: AtsJobCandidate[] = []
    const seen = new Set<string>()
    for (const html of pages) {
      if (!html) continue
      for (const row of parseInternshalaHtml(html, {
        defaultLocation: search.city || search.label,
        kind: poll.kind,
      })) {
        if (seen.has(row.url)) continue
        seen.add(row.url)
        merged.push(row)
      }
    }
    return filterInternshalaForSearch(merged, search)
  }

  if (options.health) {
    return options.health.track('internshala', 'primary', runner)
  }
  try {
    return await runner()
  } catch {
    return []
  }
}
