/** Server-side listing URL checks before jobs are returned to the UI. */

import { isSearchIndexUrl } from './listing-text'
import { isClosedOrStaleListing, parseJobPostingJsonLd } from './listing-extract'

export const URL_VALIDATE_TIMEOUT_MS = 2_500
export const URL_VALIDATE_TTL_MS = 3 * 60 * 60 * 1000
export const URL_VALIDATE_BUDGET_MS = 4_500

export type LinkCheckStatus = 'ok' | 'dead' | 'unverified'

export interface LinkCheckResult {
  url: string
  status: LinkCheckStatus
  reason?: string
  company?: string
  companyDomain?: string
}

const cache = new Map<string, { at: number; result: LinkCheckResult }>()

const DEAD_STATUS = new Set([404, 410])

/** Narrow soft-dead phrases — avoid bare "404" / generic "not found". */
const SOFT_DEAD =
  /\b(?:page not found|job not found|listing not found|this job has been filled|job has been filled|position has been filled|listing has expired|this job has expired|job posting has expired|\bexpired\b|applications?\s+closed|applications?\s+are\s+closed|no longer accepting applications|this vacancy has closed|posting is closed|role has been filled|no longer available)\b/i

const BLOG_HOST =
  /(?:^|\.)(?:medium|substack|wordpress|blogger|blogspot|hashnode|dev\.to|thenewviews|techcrunch|forbes|businessinsider)\./i

const BLOG_PATH = /\/(?:blog|article|news|stories|posts?)\//i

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
  if (SOFT_DEAD.test(text)) return true
  const json = parseJobPostingJsonLd(html)
  if (json?.closed) return true
  if (json?.validThrough && isClosedOrStaleListing({ validThrough: json.validThrough, description: text })) {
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

function employerFromHtml(html: string): { company?: string; companyDomain?: string } {
  const json = parseJobPostingJsonLd(html)
  if (!json?.company) return {}
  let companyDomain: string | undefined
  const orgMatch =
    html.match(/"hiringOrganization"\s*:\s*\{[^}]*?"url"\s*:\s*"([^"]+)"/i)?.[1] ||
    html.match(/"hiringOrganization"\s*:\s*\{[^}]*?"sameAs"\s*:\s*"([^"]+)"/i)?.[1]
  if (orgMatch) {
    try {
      companyDomain = new URL(orgMatch).hostname.replace(/^www\./i, '')
    } catch {
      // ignore
    }
  }
  return { company: json.company, companyDomain }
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
      'User-Agent': 'CatalystJobResearch/1.0',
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

  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? URL_VALIDATE_TIMEOUT_MS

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
      const html = (await getResponse.text()).slice(0, 80_000)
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
      const employer = employerFromHtml(html)
      const canonical = extractCanonicalUrl(html, getFinal)
      return remember(trimmed, {
        url: canonical || getFinal,
        status: 'ok',
        company: employer.company,
        companyDomain: employer.companyDomain,
      })
    } catch {
      return remember(trimmed, { url: finalUrl, status: 'unverified', reason: 'body' })
    }
  } catch {
    return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'error' })
  }
}

export async function validateListingUrls<T extends { url: string; company?: string; title?: string }>(
  items: T[],
  options: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    budgetMs?: number
    minKeep?: number
  } = {}
): Promise<Array<T & { url: string; linkUnverified?: boolean; company?: string; companyDomain?: string }>> {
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

  const kept: Array<T & { url: string; linkUnverified?: boolean; company?: string; companyDomain?: string }> = []
  const dropLog: Array<{ url: string; reason?: string }> = []
  for (let i = 0; i < items.length; i += 1) {
    const check = checks[i]
    if (check.status === 'dead') {
      dropLog.push({ url: items[i].url, reason: check.reason })
      continue
    }
    kept.push({
      ...items[i],
      url: check.url || items[i].url,
      linkUnverified: check.status === 'unverified',
      company: check.company || items[i].company,
      companyDomain: check.companyDomain,
    })
  }

  if (dropLog.length > 0) {
    console.info('[jobs.url] dropped', { count: dropLog.length, sample: dropLog.slice(0, 8) })
  }

  // Never wipe a result set entirely — keep the best unverified leftovers for the UI.
  if (kept.length === 0 && items.length > 0) {
    console.warn('[jobs.url] all candidates dead; keeping top as unverified', { count: items.length })
    return items.slice(0, minKeep).map((item) => ({
      ...item,
      linkUnverified: true,
    }))
  }

  // If validation was too aggressive, top up with unverified originals until minKeep.
  if (kept.length < minKeep) {
    const keptUrls = new Set(kept.map((item) => item.url))
    for (const item of items) {
      if (kept.length >= minKeep) break
      if (keptUrls.has(item.url)) continue
      if (dropLog.some((row) => row.url === item.url && (row.reason === 'soft-404' || row.reason === 'not-job-posting' || row.reason === '404' || row.reason === '410'))) {
        continue
      }
      kept.push({ ...item, linkUnverified: true })
      keptUrls.add(item.url)
    }
  }

  return kept
}
