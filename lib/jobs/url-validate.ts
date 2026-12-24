/** Server-side listing URL checks before jobs are returned to the UI. */

import { isDedicatedJobPostingUrl, isSearchIndexUrl } from './listing-text'
import {
  extractPostedDateFromHtml,
  isClosedOrStaleListing,
  parseJobPostingJsonLd,
} from './listing-extract'
import { extractEmployerFromHtml } from './employer-extract'
import { preferDeeperJobUrl } from './listing-url'
import { displayCompanyName } from './location-match'

export const URL_VALIDATE_TIMEOUT_MS = 2_800
export const URL_VALIDATE_TTL_MS = 3 * 60 * 60 * 1000
export const URL_VALIDATE_BUDGET_MS = 4_000
/** InternSG closed badges sit ~145KB into ~196KB pages, after CSS-heavy heads. */
export const URL_VALIDATE_HTML_LIMIT = 220_000

export type LinkCheckStatus = 'ok' | 'dead' | 'unverified'

export interface LinkCheckResult {
  url: string
  status: LinkCheckStatus
  reason?: string
  company?: string
  companyDomain?: string
  /** ISO posted/updated timestamp extracted from the live page when available. */
  datePosted?: string
}

const cache = new Map<string, { at: number; result: LinkCheckResult }>()

const DEAD_STATUS = new Set([404, 410])

/** Narrow soft-dead phrases — avoid bare "404" / generic "not found". */
const SOFT_DEAD =
  /\b(?:page not found|job not found|listing not found|this job has been filled|job has been filled|position has been filled|this position is already closed|listing has expired|this job has expired|job posting has expired|\bexpired\b|applications?\s+closed|applications?\s+are\s+closed|no longer accepting(?:\s+applications)?|this vacancy has closed|posting is closed|role has been filled|no longer available)\b/i

const BLOG_HOST =
  /(?:^|\.)(?:medium|substack|wordpress|blogger|blogspot|hashnode|dev\.to|thenewviews|techcrunch|forbes|businessinsider|papercutsg)\./i

const BLOG_PATH =
  /\/(?:blog|article|news|stories|posts?|career-advice|articleshow|advice|resources\/articles?)\b/i

const APPLY_HINT =
  /\b(?:apply now|apply for this|submit application|start application|easy apply|apply on company site)\b/i

const GENERIC_CAREERS_PATH =
  /\/(?:careers|career|jobs|job-openings|openings|vacancies|opportunities)\/?$/i

export function clearUrlValidationCache(): void {
  cache.clear()
}

/** jobs.lever.co/{company}/{uuid} → api.lever.co posting. */
export function parseLeverPostingUrl(
  url: string
): { company: string; postingId: string; hostedUrl: string } | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (host !== 'jobs.lever.co') return null
    const parts = parsed.pathname.split('/').filter(Boolean)
    if (parts.length < 2) return null
    const company = parts[0]
    const postingId = parts[1]
    if (!/^[A-Za-z0-9_-]+$/.test(company)) return null
    if (!/^[0-9a-f-]{36}$/i.test(postingId)) return null
    return {
      company,
      postingId,
      hostedUrl: `https://jobs.lever.co/${company}/${postingId}`,
    }
  } catch {
    return null
  }
}

/** Greenhouse board job id from boards / embed / Squarepoint careers URLs. */
export function parseGreenhouseJobUrl(
  url: string
): { company: string; jobId: string } | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    const ghJid = parsed.searchParams.get('gh_jid') || parsed.searchParams.get('id')
    if (host === 'squarepoint-capital.com' || host.endsWith('.squarepoint-capital.com')) {
      if (ghJid && /^\d+$/.test(ghJid)) return { company: 'squarepointcapital', jobId: ghJid }
    }
    // Absolute Greenhouse job links sometimes sit behind a company careers host with gh_jid.
    if (ghJid && /^\d+$/.test(ghJid) && /squarepoint/i.test(`${host}${parsed.pathname}${parsed.search}`)) {
      return { company: 'squarepointcapital', jobId: ghJid }
    }
    if (host !== 'boards.greenhouse.io' && host !== 'job-boards.greenhouse.io') return null
    if (/\/embed\/job_app/i.test(parsed.pathname)) {
      const company = parsed.searchParams.get('for')
      const token = parsed.searchParams.get('token') || ghJid
      if (company && token && /^\d+$/.test(token)) return { company, jobId: token }
      return null
    }
    const path = parsed.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/i)
    if (path) return { company: path[1], jobId: path[2] }
    // /squarepointcapital/jobs?gh_jid=6201998 style list deep-links
    if (ghJid && /^\d+$/.test(ghJid)) {
      const board = parsed.pathname.match(/^\/([^/]+)/)?.[1]
      if (board && !/^(?:embed|jobs?)$/i.test(board)) return { company: board, jobId: ghJid }
    }
    return null
  } catch {
    return null
  }
}

function isoFromEpochMs(ms: number, now = Date.now()): string | undefined {
  if (!Number.isFinite(ms) || ms <= 0) return undefined
  if (ms > now + 2 * 24 * 60 * 60 * 1000) return undefined
  return new Date(ms).toISOString()
}

/** Prefer Lever updatedAt; fall back to createdAt only when it is still recent (<365d). */
function leverDatePosted(
  data: { createdAt?: number; updatedAt?: number },
  now = Date.now()
): string | undefined {
  const yearMs = 365 * 24 * 60 * 60 * 1000
  if (typeof data.updatedAt === 'number') {
    const iso = isoFromEpochMs(data.updatedAt, now)
    if (iso) {
      const age = now - data.updatedAt
      if (age <= yearMs) return iso
    }
  }
  if (typeof data.createdAt === 'number') {
    const age = now - data.createdAt
    if (age > yearMs) return undefined
    return isoFromEpochMs(data.createdAt, now)
  }
  return undefined
}

async function validateViaLeverApi(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<LinkCheckResult | null> {
  const parsed = parseLeverPostingUrl(url)
  if (!parsed) return null
  const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(parsed.company)}/${encodeURIComponent(parsed.postingId)}`
  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    // API 404 is not proof the hosted page is gone — fall through to HTML verify.
    // A failed API check must not drop a live card.
    if (DEAD_STATUS.has(response.status) || !response.ok) return null
    const data = (await response.json()) as {
      text?: string
      hostedUrl?: string
      createdAt?: number
      updatedAt?: number
      categories?: { team?: string }
    }
    if (!data?.text && !data?.hostedUrl) return null
    return {
      url: data.hostedUrl || parsed.hostedUrl,
      status: 'ok',
      company: parsed.company.toUpperCase() === 'CSIT' ? 'CSIT' : undefined,
      datePosted: leverDatePosted(data),
    }
  } catch {
    return null
  }
}

async function enrichGreenhouseDatePosted(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<string | undefined> {
  const parsed = parseGreenhouseJobUrl(url)
  if (!parsed) return undefined
  const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(parsed.company)}/jobs/${encodeURIComponent(parsed.jobId)}`
  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystJobResearch/1.0' },
      signal: AbortSignal.timeout(Math.min(timeoutMs, 2_000)),
    })
    if (!response.ok) return undefined
    const data = (await response.json()) as { updated_at?: string }
    if (!data?.updated_at) return undefined
    const parsedDate = Date.parse(data.updated_at)
    if (Number.isNaN(parsedDate)) return undefined
    return new Date(parsedDate).toISOString()
  } catch {
    return undefined
  }
}

function cached(url: string): LinkCheckResult | null {
  const hit = cache.get(url)
  if (!hit) return null
  if (Date.now() - hit.at > URL_VALIDATE_TTL_MS) {
    cache.delete(url)
    return null
  }
  return hit.result
}

function remember(url: string, result: LinkCheckResult): LinkCheckResult {
  cache.set(url, { at: Date.now(), result })
  return result
}

function looksGenericLanding(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (isDedicatedJobPostingUrl(url)) return false
    if (isSearchIndexUrl(url)) return true
    if (GENERIC_CAREERS_PATH.test(parsed.pathname) && !parsed.search) return true
    if (/\/open-opportunities\/?$/i.test(parsed.pathname)) return true
    if (/\/search\/?$/i.test(parsed.pathname)) return true
    return false
  } catch {
    return true
  }
}

export function extractCanonicalUrl(html: string, pageUrl: string): string | null {
  const canonical =
    html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1] ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i)?.[1]
  const og =
    html.match(/<meta[^>]+property=["']og:url["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:url["']/i)?.[1]
  const raw = (canonical || og || '').trim()
  if (!raw) return null
  try {
    const resolved = new URL(raw, pageUrl).toString()
    if (looksGenericLanding(resolved)) return null
    return resolved
  } catch {
    return null
  }
}

function stripToText(html: string, limit = 12_000): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, limit)
}

export function pageLooksDead(html: string): boolean {
  const text = stripToText(html)
  // InternSG splits the badge: This position is <strong>already closed</strong>
  if (
    /isg-job-closed/i.test(html) ||
    /this position is already closed/i.test(text) ||
    /this position is already closed/i.test(html.replace(/<[^>]+>/g, ' '))
  ) {
    return true
  }
  // Check raw markup first — some boards put "Expired" / "Applications closed" in badges.
  // Avoid bare \bExpired\b (matches cookie/session scripts); prefer job-badge phrasing.
  if (
    /\bApplications?\s+closed\b/i.test(html) ||
    /\b(?:listing|job|posting|position)\s+is\s+expired\b/i.test(html) ||
    /\b(?:listing|job|posting|position)\s+expired\b/i.test(html) ||
    /\bexpired\s+(?:listing|job|posting|position)\b/i.test(html) ||
    /\bexpired\s+and\s+no\s+longer\b/i.test(html) ||
    /\bno longer accepting\b/i.test(html)
  ) {
    return true
  }
  if (SOFT_DEAD.test(text)) return true
  const json = parseJobPostingJsonLd(html)
  if (json?.closed) return true
  if (json?.validThrough && isClosedOrStaleListing({ validThrough: json.validThrough })) {
    return true
  }
  // Only structured JobPosting.datePosted — never full-page body stale scans.
  // Related-jobs rails ("Posted 8 months ago") on live Greenhouse/LinkedIn pages
  // must not kill the primary listing.
  if (
    json?.datePosted &&
    isClosedOrStaleListing({
      datePosted: json.datePosted,
    })
  ) {
    return true
  }
  return false
}

export function pageLooksLikeBlogOrArticle(html: string, pageUrl: string): boolean {
  try {
    const host = new URL(pageUrl).hostname.replace(/^www\./i, '')
    if (BLOG_HOST.test(host) || BLOG_PATH.test(pageUrl)) return true
  } catch {
    // ignore
  }
  const json = parseJobPostingJsonLd(html)
  if (json) return false
  const text = stripToText(html, 8_000)
  if (APPLY_HINT.test(text)) return false
  if (/\b(?:job posting|we're hiring|we are hiring|open role|internship opportunity)\b/i.test(text)) {
    return false
  }
  // Article/blog chrome without apply CTA
  if (/\b(?:min read|written by|posted on|subscribe|leave a comment|share this article)\b/i.test(text)) {
    return true
  }
  return false
}

function employerFromHtml(
  html: string,
  title?: string,
  pageUrl?: string
): { company?: string; companyDomain?: string } {
  const found = extractEmployerFromHtml(html, { title, url: pageUrl })
  return {
    company: found.company || undefined,
    companyDomain: found.companyDomain,
  }
}

/** Prefer a clean ATS seed name when the scrape looks like a nav/product blurb. */
export function finalizeValidatedCompany(scraped: string, original: string): string {
  const rawScraped = String(scraped || '').trim()
  const rawOriginal = String(original || '').trim()
  const cleanedScraped = displayCompanyName(
    rawScraped
      .replace(/\.\s*See\b.*$/i, '')
      .replace(/\s+Identity Governance\b.*$/i, '')
      .replace(/\s+Back$/i, '')
      .trim()
  )
  const cleanedOriginal = displayCompanyName(rawOriginal)
  const preferredOriginal = cleanedOriginal || rawOriginal
  const preferredScraped = cleanedScraped || rawScraped

  if (!preferredScraped) return preferredOriginal
  if (!preferredOriginal) return preferredScraped

  // Scrape is a long product/page title — keep the seed company.
  if (preferredScraped.length > preferredOriginal.length + 8) return preferredOriginal
  if (/\b(?:see|learn more|back|governance)\b/i.test(preferredScraped) && preferredOriginal) {
    return preferredOriginal
  }
  // Prefer the cleaned form of whichever we keep.
  return displayCompanyName(preferredScraped) || preferredScraped
}

async function request(
  url: string,
  method: 'HEAD' | 'GET',
  fetchImpl: typeof fetch,
  timeoutMs: number,
  lookupFn?: (hostname: string) => Promise<string[]>,
): Promise<Response> {
  const { safeFetch } = await import('@/lib/security/safe-fetch')
  return safeFetch(url, {
    method,
    timeoutMs,
    maxBytes: 250_000,
    fetchImpl,
    lookupFn,
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent':
        'Mozilla/5.0 (compatible; CatalystJobResearch/1.0; +https://catalyst.local)',
    },
  })
}

export async function validateListingUrl(
  url: string,
  options: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    /** Test-only DNS override; production always uses real DNS via safeFetch. */
    lookupFn?: (hostname: string) => Promise<string[]>
  } = {}
): Promise<LinkCheckResult> {
  const trimmed = url.trim()
  const hit = cached(trimmed)
  if (hit) return hit

  if (!/^https?:\/\//i.test(trimmed)) {
    return remember(trimmed, { url: trimmed, status: 'dead', reason: 'invalid' })
  }
  try {
    const host = new URL(trimmed).hostname.replace(/^www\./i, '')
    if (BLOG_HOST.test(host) || BLOG_PATH.test(trimmed)) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: 'not-job-posting' })
    }
  } catch {
    return remember(trimmed, { url: trimmed, status: 'dead', reason: 'invalid' })
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const lookupFn = options.lookupFn
  const timeoutMs =
    options.timeoutMs ??
    (/internsg\.com/i.test(trimmed) ? 5_000 : URL_VALIDATE_TIMEOUT_MS)

  // Lever HTML pages are huge (~700KB) and often time out — prefer the public JSON API.
  if (parseLeverPostingUrl(trimmed)) {
    const viaApi = await validateViaLeverApi(trimmed, fetchImpl, timeoutMs)
    if (viaApi) return remember(trimmed, viaApi)
  }

  // Greenhouse / Squarepoint: seed date from boards-api so Posted survives HTML blocks.
  // Prefer API-first for Squarepoint — careers HTML redirects to a generic list and drops the date.
  let greenhouseDatePosted: string | undefined
  const greenhouseParsed = parseGreenhouseJobUrl(trimmed)
  if (greenhouseParsed) {
    greenhouseDatePosted = await enrichGreenhouseDatePosted(trimmed, fetchImpl, timeoutMs)
    if (
      greenhouseDatePosted &&
      /squarepoint/i.test(`${greenhouseParsed.company} ${trimmed}`)
    ) {
      return remember(trimmed, {
        url: trimmed,
        status: 'ok',
        company: 'Squarepoint Capital',
        datePosted: greenhouseDatePosted,
      })
    }
  }

  try {
    let response: Response | null = null
    let usedHead = false
    try {
      response = await request(trimmed, 'HEAD', fetchImpl, timeoutMs, lookupFn)
      usedHead = true
      if (response.status === 405 || response.status === 501 || response.status === 403) {
        response = null
        usedHead = false
      }
    } catch {
      response = null
      usedHead = false
    }

    if (!response) {
      try {
        response = await request(trimmed, 'GET', fetchImpl, timeoutMs, lookupFn)
      } catch {
        return remember(trimmed, {
          url: trimmed,
          status: 'unverified',
          reason: 'timeout',
          datePosted: greenhouseDatePosted,
        })
      }
    }

    const finalUrl = response.url || trimmed
    if (DEAD_STATUS.has(response.status)) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: String(response.status) })
    }
    if (response.status === 403 || response.status === 401 || response.status === 429) {
      return remember(trimmed, {
        url: finalUrl,
        status: 'unverified',
        reason: String(response.status),
        datePosted: greenhouseDatePosted,
      })
    }
    // Soft-fail transient / blocked statuses — keep as unverified instead of dropping.
    if (!response.ok) {
      return remember(trimmed, {
        url: trimmed,
        status: 'unverified',
        reason: String(response.status),
        datePosted: greenhouseDatePosted,
      })
    }
    if (looksGenericLanding(finalUrl) && finalUrl.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
      // LinkedIn /jobs/view/ often bounces bots to search/login. Keep the posting unverified.
      if (isDedicatedJobPostingUrl(trimmed)) {
        return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'redirected-generic' })
      }
      return remember(trimmed, { url: trimmed, status: 'dead', reason: 'redirected-generic' })
    }

    try {
      const getResponse = usedHead ? await request(trimmed, 'GET', fetchImpl, timeoutMs, lookupFn) : response
      if (DEAD_STATUS.has(getResponse.status)) {
        return remember(trimmed, { url: trimmed, status: 'dead', reason: String(getResponse.status) })
      }
      if (getResponse.status === 403 || getResponse.status === 401 || getResponse.status === 429) {
        return remember(trimmed, {
          url: getResponse.url || finalUrl,
          status: 'unverified',
          reason: String(getResponse.status),
          datePosted: greenhouseDatePosted,
        })
      }
      if (!getResponse.ok) {
        return remember(trimmed, {
          url: trimmed,
          status: 'unverified',
          reason: String(getResponse.status),
          datePosted: greenhouseDatePosted,
        })
      }
      const html = (await getResponse.text()).slice(0, URL_VALIDATE_HTML_LIMIT)
      const getFinal = getResponse.url || finalUrl
      if (looksGenericLanding(getFinal) && getFinal.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
        if (isDedicatedJobPostingUrl(trimmed)) {
          return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'redirected-generic' })
        }
        return remember(trimmed, { url: trimmed, status: 'dead', reason: 'redirected-generic' })
      }
      if (pageLooksDead(html)) {
        return remember(trimmed, { url: trimmed, status: 'dead', reason: 'soft-404' })
      }
      if (pageLooksLikeBlogOrArticle(html, getFinal)) {
        return remember(trimmed, { url: trimmed, status: 'dead', reason: 'not-job-posting' })
      }
      const employer = employerFromHtml(html, undefined, getFinal)
      const canonical = extractCanonicalUrl(html, getFinal)
      const resolved = canonical || getFinal
      // Never replace a deeper job URL with a shallower canonical (Fivetran/Okta).
      const jobUrl = preferDeeperJobUrl(trimmed, resolved)
      const json = parseJobPostingJsonLd(html)
      let datePosted =
        greenhouseDatePosted ||
        extractPostedDateFromHtml(html) ||
        json?.datePosted ||
        undefined
      // Squarepoint embed HTML often omits a posted date; boards-api updated_at is authoritative.
      if (!datePosted && parseGreenhouseJobUrl(jobUrl || trimmed)) {
        datePosted = await enrichGreenhouseDatePosted(jobUrl || trimmed, fetchImpl, timeoutMs)
      } else if (greenhouseDatePosted) {
        datePosted = greenhouseDatePosted
      }
      // Lever HTML fallback when API was skipped / failed earlier in this request.
      if (!datePosted && parseLeverPostingUrl(trimmed)) {
        const viaApi = await validateViaLeverApi(trimmed, fetchImpl, timeoutMs)
        if (viaApi?.status === 'ok') {
          return remember(trimmed, {
            url: viaApi.url || jobUrl,
            status: 'ok',
            company: employer.company || viaApi.company,
            companyDomain: employer.companyDomain,
            datePosted: viaApi.datePosted,
          })
        }
      }
      return remember(trimmed, {
        url: jobUrl,
        status: 'ok',
        company: employer.company,
        companyDomain: employer.companyDomain,
        datePosted,
      })
    } catch {
      // Lever: last-chance API verify when the HTML body path throws / times out.
      if (parseLeverPostingUrl(trimmed)) {
        const viaApi = await validateViaLeverApi(trimmed, fetchImpl, timeoutMs)
        if (viaApi) return remember(trimmed, viaApi)
      }
      return remember(trimmed, {
        url: finalUrl,
        status: 'unverified',
        reason: 'body',
        datePosted: greenhouseDatePosted,
      })
    }
  } catch {
    if (parseLeverPostingUrl(trimmed)) {
      const viaApi = await validateViaLeverApi(trimmed, fetchImpl, timeoutMs)
      if (viaApi) return remember(trimmed, viaApi)
    }
    return remember(trimmed, {
      url: trimmed,
      status: 'unverified',
      reason: 'error',
      datePosted: greenhouseDatePosted,
    })
  }
}

export async function validateListingUrls<
  T extends { url: string; company?: string; title?: string; datePosted?: string },
>(
  items: T[],
  options: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    budgetMs?: number
    minKeep?: number
    lookupFn?: (hostname: string) => Promise<string[]>
  } = {}
): Promise<
  Array<
    T & {
      url: string
      linkUnverified?: boolean
      company?: string
      companyDomain?: string
      datePosted?: string
    }
  >
> {
  const budgetMs = options.budgetMs ?? URL_VALIDATE_BUDGET_MS
  const minKeep = options.minKeep ?? Math.min(5, items.length)
  const started = Date.now()

  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? URL_VALIDATE_TIMEOUT_MS

  const checks = await Promise.all(
    items.map(async (item) => {
      if (Date.now() - started > budgetMs) {
        // Still try Greenhouse boards-api for Posted dates when the full verify budget is spent.
        let datePosted: string | undefined
        if (parseGreenhouseJobUrl(item.url)) {
          datePosted = await enrichGreenhouseDatePosted(item.url, fetchImpl, Math.min(timeoutMs, 2_000))
        }
        return {
          url: item.url,
          status: 'unverified' as const,
          reason: 'budget',
          datePosted,
        }
      }
      return validateListingUrl(item.url, options)
    })
  )

  const kept: Array<
    T & {
      url: string
      linkUnverified?: boolean
      company?: string
      companyDomain?: string
      datePosted?: string
    }
  > = []
  const dropLog: Array<{ url: string; reason?: string }> = []
  let ok = 0
  let unverified = 0
  let expired = 0
  let article = 0
  let otherDead = 0
  for (let i = 0; i < items.length; i += 1) {
    const check = checks[i]
    if (check.status === 'dead') {
      dropLog.push({ url: items[i].url, reason: check.reason })
      if (check.reason === 'soft-404') expired += 1
      else if (check.reason === 'not-job-posting') article += 1
      else otherDead += 1
      continue
    }
    if (check.status === 'ok') ok += 1
    else unverified += 1
    const resolvedUrl = check.url || items[i].url
    // LinkedIn blocks bots on /jobs/view/ — never surface a scary verify warning.
    const linkedInView = /linkedin\.com\/jobs\/view\//i.test(resolvedUrl || items[i].url)
    let datePosted = check.datePosted || items[i].datePosted
    if (!datePosted && parseGreenhouseJobUrl(resolvedUrl || items[i].url)) {
      datePosted = await enrichGreenhouseDatePosted(
        resolvedUrl || items[i].url,
        fetchImpl,
        Math.min(timeoutMs, 2_000)
      )
    }
    const originalCompany = String(items[i].company || '').trim()
    const scrapedCompany = String(check.company || '').trim()
    // Run name cleanup LAST so page-scrape "Zscaler Back" / "Git Lab" / product blurbs
    // cannot overwrite a clean ATS seed name without sanitizing.
    const mergedCompany = finalizeValidatedCompany(scrapedCompany, originalCompany)
    kept.push({
      ...items[i],
      url: resolvedUrl,
      linkUnverified: linkedInView ? false : check.status === 'unverified',
      company: mergedCompany || originalCompany || scrapedCompany,
      companyDomain: check.companyDomain || (items[i] as { companyDomain?: string }).companyDomain,
      datePosted,
    })
  }

  console.info('[jobs.url] stages', {
    fetch: items.length,
    validateOk: ok,
    unverified,
    expired,
    article,
    otherDead,
    kept: kept.length,
    sample: dropLog.slice(0, 8),
  })

  const hardDead = new Set(
    dropLog
      .filter((row) =>
        ['soft-404', 'not-job-posting', '404', '410', 'redirected-generic', 'invalid'].includes(row.reason || '')
      )
      .map((row) => row.url)
  )

  // Never wipe a result set entirely — keep leftovers that were not proven expired/articles.
  if (kept.length === 0 && items.length > 0) {
    const salvage = items.filter((item) => !hardDead.has(item.url)).slice(0, minKeep)
    console.warn('[jobs.url] all candidates dead; keeping salvage as unverified', {
      count: items.length,
      salvage: salvage.length,
    })
    return salvage.map((item) => ({
      ...item,
      linkUnverified: true,
    }))
  }

  // If validation was too aggressive, top up with unverified originals until minKeep.
  if (kept.length < minKeep) {
    const keptUrls = new Set(kept.map((item) => item.url))
    for (const item of items) {
      if (kept.length >= minKeep) break
      if (keptUrls.has(item.url) || hardDead.has(item.url)) continue
      kept.push({ ...item, linkUnverified: true })
      keptUrls.add(item.url)
    }
  }

  return kept
}
