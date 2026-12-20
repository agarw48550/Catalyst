/** Server-side listing URL checks before jobs are returned to the UI. */

import { isSearchIndexUrl } from './listing-text'
import {
  extractPostedDateFromHtml,
  isClosedOrStaleListing,
  parseJobPostingJsonLd,
} from './listing-extract'
import { extractEmployerFromHtml } from './employer-extract'
import { isGenericCareersListUrl } from './listing-url'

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

async function request(
  url: string,
  method: 'HEAD' | 'GET',
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<Response> {
  return fetchImpl(url, {
    method,
    redirect: 'follow',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent':
        'Mozilla/5.0 (compatible; CatalystJobResearch/1.0; +https://catalyst.local)',
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
}

export async function validateListingUrl(
  url: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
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
  const timeoutMs =
    options.timeoutMs ??
    (/internsg\.com/i.test(trimmed) ? 5_000 : URL_VALIDATE_TIMEOUT_MS)

  try {
    let response: Response | null = null
    let usedHead = false
    try {
      response = await request(trimmed, 'HEAD', fetchImpl, timeoutMs)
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
        response = await request(trimmed, 'GET', fetchImpl, timeoutMs)
      } catch {
        return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'timeout' })
      }
    }

    const finalUrl = response.url || trimmed
    if (DEAD_STATUS.has(response.status)) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: String(response.status) })
    }
    if (response.status === 403 || response.status === 401 || response.status === 429) {
      return remember(trimmed, { url: finalUrl, status: 'unverified', reason: String(response.status) })
    }
    // Soft-fail transient / blocked statuses — keep as unverified instead of dropping.
    if (!response.ok) {
      return remember(trimmed, { url: trimmed, status: 'unverified', reason: String(response.status) })
    }
    if (looksGenericLanding(finalUrl) && finalUrl.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: 'redirected-generic' })
    }

    try {
      const getResponse = usedHead ? await request(trimmed, 'GET', fetchImpl, timeoutMs) : response
      if (DEAD_STATUS.has(getResponse.status)) {
        return remember(trimmed, { url: trimmed, status: 'dead', reason: String(getResponse.status) })
      }
      if (getResponse.status === 403 || getResponse.status === 401 || getResponse.status === 429) {
        return remember(trimmed, {
          url: getResponse.url || finalUrl,
          status: 'unverified',
          reason: String(getResponse.status),
        })
      }
      if (!getResponse.ok) {
        return remember(trimmed, { url: trimmed, status: 'unverified', reason: String(getResponse.status) })
      }
      const html = (await getResponse.text()).slice(0, URL_VALIDATE_HTML_LIMIT)
      const getFinal = getResponse.url || finalUrl
      if (looksGenericLanding(getFinal) && getFinal.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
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
      // Keep a dedicated job page when the board canonical is only a careers list.
      const jobUrl = isGenericCareersListUrl(resolved) ? trimmed : resolved
      const json = parseJobPostingJsonLd(html)
      const datePosted =
        extractPostedDateFromHtml(html) || json?.datePosted || undefined
      return remember(trimmed, {
        url: jobUrl,
        status: 'ok',
        company: employer.company,
        companyDomain: employer.companyDomain,
        datePosted,
      })
    } catch {
      return remember(trimmed, { url: finalUrl, status: 'unverified', reason: 'body' })
    }
  } catch {
    return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'error' })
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

  const checks = await Promise.all(
    items.map(async (item) => {
      if (Date.now() - started > budgetMs) {
        return { url: item.url, status: 'unverified' as const, reason: 'budget' }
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
    kept.push({
      ...items[i],
      url: check.url || items[i].url,
      linkUnverified: check.status === 'unverified',
      company: check.company || items[i].company,
      companyDomain: check.companyDomain || (items[i] as { companyDomain?: string }).companyDomain,
      datePosted: check.datePosted || items[i].datePosted,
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
