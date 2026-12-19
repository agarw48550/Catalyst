/** Server-side listing URL checks before jobs are returned to the UI. */

import { isSearchIndexUrl } from './listing-text'

export const URL_VALIDATE_TIMEOUT_MS = 3_000
export const URL_VALIDATE_TTL_MS = 3 * 60 * 60 * 1000

export type LinkCheckStatus = 'ok' | 'dead' | 'unverified'

export interface LinkCheckResult {
  url: string
  status: LinkCheckStatus
  reason?: string
}

const cache = new Map<string, { at: number; result: LinkCheckResult }>()

const DEAD_STATUS = new Set([404, 410])

const SOFT_404 =
  /\b(?:not found|page not found|404|no longer available|this job has been filled|job has been filled|position has been filled|listing has expired|this job has expired|job posting has expired)\b/i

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

function pageLooksDead(html: string): boolean {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 12_000)
  return SOFT_404.test(text)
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
    if (!response.ok) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: String(response.status) })
    }
    if (looksGenericLanding(finalUrl) && finalUrl.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: 'redirected-generic' })
    }

    let html = ''
    try {
      if (response.bodyUsed || !response.body || response.body == null || String(response.headers.get('content-type') || '').includes('html') || response.status === 200) {
        const getResponse = usedHead
          ? await request(trimmed, 'GET', fetchImpl, timeoutMs)
          : response
        if (DEAD_STATUS.has(getResponse.status)) {
          return remember(trimmed, { url: trimmed, status: 'dead', reason: String(getResponse.status) })
        }
        if (getResponse.status === 403 || getResponse.status === 401) {
          return remember(trimmed, { url: getResponse.url || finalUrl, status: 'unverified', reason: String(getResponse.status) })
        }
        html = (await getResponse.text()).slice(0, 80_000)
        const getFinal = getResponse.url || finalUrl
        if (looksGenericLanding(getFinal) && getFinal.replace(/\/$/, '') !== trimmed.replace(/\/$/, '')) {
          return remember(trimmed, { url: trimmed, status: 'dead', reason: 'redirected-generic' })
        }
        if (pageLooksDead(html)) {
          return remember(trimmed, { url: trimmed, status: 'dead', reason: 'soft-404' })
        }
        const canonical = extractCanonicalUrl(html, getFinal)
        return remember(trimmed, { url: canonical || getFinal, status: 'ok' })
      }
    } catch {
      return remember(trimmed, { url: finalUrl, status: 'unverified', reason: 'body' })
    }

    if (html && pageLooksDead(html)) {
      return remember(trimmed, { url: trimmed, status: 'dead', reason: 'soft-404' })
    }
    const canonical = html ? extractCanonicalUrl(html, finalUrl) : null
    return remember(trimmed, { url: canonical || finalUrl, status: 'ok' })
  } catch {
    return remember(trimmed, { url: trimmed, status: 'unverified', reason: 'error' })
  }
}

export async function validateListingUrls<T extends { url: string }>(
  items: T[],
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<Array<T & { url: string; linkUnverified?: boolean }>> {
  const checks = await Promise.all(items.map((item) => validateListingUrl(item.url, options)))
  const kept: Array<T & { url: string; linkUnverified?: boolean }> = []
  for (let i = 0; i < items.length; i += 1) {
    const check = checks[i]
    if (check.status === 'dead') continue
    kept.push({
      ...items[i],
      url: check.url || items[i].url,
      linkUnverified: check.status === 'unverified',
    })
  }
  return kept
}
