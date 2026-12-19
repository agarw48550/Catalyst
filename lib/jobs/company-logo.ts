const AGGREGATOR_HOST =
  /(?:^|\.)(?:adzuna|jobicy|indeed|glassdoor|linkedin|jooble|jora|iagora|prosple|jobfound|nodesk|internearn|internsg|weworkremotely|remoteok|remotive|workingnomads|flexjobs|remote\.co|google|bing|greenhouse|lever|myworkdayjobs|ashbyhq|workable|jobvite|targetjobs|thenewviews|mycareersfuture|brightnetwork|gradcracker|prospects\.ac|handshake|wellfound|angel\.co|techgig|content\.techgig|naukri|jobstreet|seek)\./i

/**
 * Prefer an explicit employer domain from JobPosting / page extract.
 * Never invent "<company>.com" from a title or display name — that produces
 * globe favicons for nonsense hosts like softwareengineeringinternship2027.com.
 */
export function companyDomain(input: {
  url?: string | null
  company?: string | null
  companyDomain?: string | null
}): string | null {
  if (input.companyDomain?.trim()) {
    const host = input.companyDomain.trim().replace(/^www\./i, '').toLowerCase()
    if (host.includes('.') && !AGGREGATOR_HOST.test(host)) return host
  }
  const url = (input.url || '').trim()
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase()
      if (host && !AGGREGATOR_HOST.test(host) && host.includes('.')) return host
    } catch {
      // ignore
    }
  }
  return null
}

export function companyLogoUrl(input: {
  url?: string | null
  company?: string | null
  companyDomain?: string | null
}): string | null {
  const domain = companyDomain(input)
  if (!domain) return null
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`
}

export function companyInitial(company: string): string {
  const trimmed = company.trim()
  if (!trimmed || /^(?:\?|n\/?a|unknown|see listing|employer on listing|company)$/i.test(trimmed)) {
    return '?'
  }
  // Prefer the first letter/number so translated placeholders and titles stay consistent.
  const match = trimmed.match(/[A-Za-z0-9\u00C0-\u024F\u0900-\u097F\u0B00-\u0B7F]/)
  return match ? match[0].toUpperCase() : '?'
}

export function companyBadgeColor(company: string): string {
  let hash = 0
  for (const char of company) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  const hues = [152, 198, 28, 265, 12, 210]
  return `hsl(${hues[hash % hues.length]} 42% 42%)`
}
