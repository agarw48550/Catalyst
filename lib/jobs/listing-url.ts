/** Normalize and canonicalize job listing URLs before storage / dedupe. */

export function decodeHtmlEntities(value: string): string {
  let text = String(value || '')
  // Search snippets sometimes double-encode: &amp;amp; or %26amp%3B
  for (let i = 0; i < 3; i += 1) {
    const next = text
      .replace(/&amp;/gi, '&')
      .replace(/&#38;/g, '&')
      .replace(/&#x26;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
    if (next === text) break
    text = next
  }
  try {
    if (/%[0-9a-f]{2}/i.test(text)) text = decodeURIComponent(text)
  } catch {
    // keep partially encoded URLs
  }
  return text.replace(/&amp;/gi, '&')
}

/** Prefer https and turn Greenhouse embed links into job-boards.greenhouse.io/<co>/jobs/<id>. */
export function canonicalizeListingUrl(raw: string): string {
  const decoded = decodeHtmlEntities(String(raw || '').trim())
  if (!decoded) return ''
  let href = decoded
  if (/^http:\/\//i.test(href)) href = `https://${href.slice('http://'.length)}`
  try {
    const url = new URL(href)
    url.hash = ''
    const host = url.hostname.replace(/^www\./i, '').toLowerCase()

    if (host === 'job-boards.greenhouse.io' || host === 'boards.greenhouse.io') {
      const embed = /\/embed\/job_app\/?/i.test(url.pathname)
      const company = url.searchParams.get('for')
      const token = url.searchParams.get('token')
      if (embed && company && token && /^\d+$/.test(token)) {
        return `https://job-boards.greenhouse.io/${encodeURIComponent(company)}/jobs/${token}`
      }
      const path = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/i)
      if (path) {
        return `https://job-boards.greenhouse.io/${path[1]}/jobs/${path[2]}`
      }
    }

    return url.toString().replace(/\/$/, '')
  } catch {
    return decoded
  }
}

/** Host + job id, ignoring locale prefixes such as /en/ and /it/. */
export function listingIdentityKey(url: string): string {
  const canonical = canonicalizeListingUrl(url) || url
  try {
    const parsed = new URL(canonical)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    let path = parsed.pathname.replace(/\/+$/, '') || '/'
    path = path.replace(/^\/(?:en|it|fr|de|es|zh|ja|ko)(?=\/)/i, '')
    const greenhouse = path.match(/\/jobs\/(\d+)$/i)
    if (greenhouse) return `${host}|gh:${greenhouse[1]}`
    const jobId = `${path} ${parsed.search}`.match(/\b([A-Z]{2,}\d{4,}|\d{5,})\b/i)
    if (jobId) return `${host}|id:${jobId[1].toLowerCase()}`
    return `${host}${path}`.toLowerCase()
  } catch {
    return canonical.toLowerCase()
  }
}
