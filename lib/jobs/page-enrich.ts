import { extractListingContent, type ExtractedListing } from './listing-extract'
import { extractEmployerFromHtml } from './employer-extract'

export const PAGE_ENRICH_TIMEOUT_MS = 2000
export const PAGE_ENRICH_TOP_N = 4

const pageCache = new Map<string, string>()

export function clearPageEnrichCache(): void {
  pageCache.clear()
}

async function fetchPageHtml(
  url: string,
  options: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    lookupFn?: (hostname: string) => Promise<string[]>
  } = {}
): Promise<string> {
  const cached = pageCache.get(url)
  if (cached != null) return cached

  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? PAGE_ENRICH_TIMEOUT_MS
  try {
    const { safeFetch } = await import('@/lib/security/safe-fetch')
    const response = await safeFetch(url, {
      fetchImpl,
      lookupFn: options.lookupFn,
      timeoutMs,
      maxBytes: 180_000,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'CatalystJobResearch/1.0',
      },
    })
    if (!response.ok) {
      pageCache.set(url, '')
      return ''
    }
    const html = await response.text()
    // Cap cache payload — we only need head/JSON-LD/og + a bit of body
    const clipped = html.slice(0, 180_000)
    pageCache.set(url, clipped)
    return clipped
  } catch {
    pageCache.set(url, '')
    return ''
  }
}

export async function enrichListingFromUrl(
  input: { url: string; title?: string; snippet?: string },
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<ExtractedListing> {
  const html = await fetchPageHtml(input.url, options)
  const extracted = extractListingContent(html, {
    snippet: input.snippet,
    title: input.title,
  })
  if (!html) return extracted
  const employer = extractEmployerFromHtml(html, {
    title: input.title,
    fallbackCompany: extracted.company,
    url: input.url,
  })
  return {
    ...extracted,
    company: employer.company || extracted.company,
    companyDomain: employer.companyDomain || extracted.companyDomain,
  }
}

/** Fetch top N pages in parallel with a short per-page timeout; cache by URL. */
export async function enrichTopListings<T extends { url: string; title?: string; description?: string }>(
  items: T[],
  options: {
    topN?: number
    fetchImpl?: typeof fetch
    timeoutMs?: number
    apply: (item: T, extracted: ExtractedListing) => T
  }
): Promise<T[]> {
  const topN = options.topN ?? PAGE_ENRICH_TOP_N
  const head = items.slice(0, topN)
  const tail = items.slice(topN)

  // Hard per-page timeout + parallel cap: never let one slow host block the match path.
  const timeoutMs = options.timeoutMs ?? PAGE_ENRICH_TIMEOUT_MS
  const enrichedHead = await Promise.all(
    head.map(async (item) => {
      try {
        const extracted = await enrichListingFromUrl(
          { url: item.url, title: item.title, snippet: item.description },
          { fetchImpl: options.fetchImpl, timeoutMs }
        )
        return options.apply(item, extracted)
      } catch {
        return item
      }
    })
  )

  return [...enrichedHead, ...tail]
}
