/** Normalize and canonicalize job listing URLs before storage / dedupe. */

export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
}

/** Prefer https and turn Greenhouse embed links into boards.greenhouse.io/<co>/jobs/<id>. */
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
      const embed = url.pathname.match(/\/embed\/job_app\/?/i)
      const company = url.searchParams.get('for') || url.searchParams.get('token') ? url.searchParams.get('for') : null
      const token = url.searchParams.get('token')
      if (embed && company && token && /^\d+$/.test(token)) {
        return `https://boards.greenhouse.io/${encodeURIComponent(company)}/jobs/${token}`
      }
      const path = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/i)
      if (path) {
        return `https://boards.greenhouse.io/${path[1]}/jobs/${path[2]}`
      }
    }

    return url.toString().replace(/\/$/, '')
  } catch {
    return decoded
  }
}
