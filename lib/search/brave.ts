/** Optional Brave Search (key-gated). Used only as a web gap-filler. */

export interface BraveSearchHit {
  title: string
  url: string
  content: string
}

export function braveConfigured(): boolean {
  return Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim())
}

export async function searchBrave(
  query: string,
  maxResults = 6,
  options: { fetchImpl?: typeof fetch } = {}
): Promise<BraveSearchHit[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY?.trim()
  if (!key) throw new Error('BRAVE_SEARCH_API_KEY is not set')
  const fetchImpl = options.fetchImpl ?? fetch
  const url = new URL('https://api.search.brave.com/res/v1/web/search')
  url.searchParams.set('q', query)
  url.searchParams.set('count', String(Math.min(20, Math.max(1, maxResults))))
  const response = await fetchImpl(url.toString(), {
    headers: {
      Accept: 'application/json',
      'X-Subscription-Token': key,
      'User-Agent': 'CatalystJobResearch/1.0',
    },
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new Error(`Brave search ${response.status}`)
  const payload = (await response.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string }> }
  }
  const results = payload.web?.results || []
  return results
    .map((row) => ({
      title: String(row.title || '').trim(),
      url: String(row.url || '').trim(),
      content: String(row.description || '').trim(),
    }))
    .filter((row) => row.title && row.url)
    .slice(0, maxResults)
}
