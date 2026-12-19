import { parseJobPostingJsonLd } from './listing-extract'
import { isJobBoardName, isTeamOrDepartmentName, isUnknownCompany } from './company-from-title'

const ROLE_WORDS =
  /\b(?:intern(?:ship)?|graduate|software|engineering|engineer|analyst|developer|designer|manager|assistant|associate|remote|full[\s-]?time|part[\s-]?time)\b/i

export function extractOgSiteName(html: string): string | null {
  const match =
    html.match(/<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i)?.[1]
  const value = match?.trim()
  if (
    !value ||
    isJobBoardName(value) ||
    /^(?:targetjobs|indeed|linkedin|glassdoor|techgig|prosple|jora|internsg|mycareersfuture)$/i.test(value) ||
    /targetjobs|indeed|linkedin|glassdoor|techgig|prosple|jora|internsg/i.test(value)
  ) {
    return null
  }
  return value
}

export function employerFromInternSgUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase()
    if (!/internsg\.com$/i.test(host)) return null
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    // Common shapes: /company/<slug>/... or /<company-slug>/<role>
    const companyIdx = parts.findIndex((part) => /^compan(?:y|ies)$/i.test(part))
    const slug = companyIdx >= 0 ? parts[companyIdx + 1] : parts[0]
    if (!slug || /^(?:jobs?|internships?|search|about|login|register)$/i.test(slug)) return null
    const spaced = slug.replace(/[-_]+/g, ' ').trim()
    const name =
      !spaced.includes(' ') && spaced.length <= 4
        ? spaced.toUpperCase()
        : spaced.replace(/\b\w/g, (char) => char.toUpperCase())
    if (name.length < 2 || ROLE_WORDS.test(name)) return null
    return name
  } catch {
    return null
  }
}

export function extractEmployerFromText(text: string, title?: string): string | null {
  const hay = text.replace(/\s+/g, ' ').trim()
  const patterns = [
    /\bJoin\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s+as\b/,
    /\b(?:at|with)\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\b/,
    /\b(?:employer|company|organisation|organization)\s*[:\-–]\s*([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})/i,
    /\b([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,3})\s+is\s+(?:hiring|looking for|recruiting)\b/,
  ]
  for (const pattern of patterns) {
    const match = hay.match(pattern)
    const candidate = match?.[1]?.trim()
    if (!candidate || ROLE_WORDS.test(candidate) || candidate.length < 2) continue
    if (title && title.toLowerCase().includes(candidate.toLowerCase()) && candidate.split(/\s+/).length > 3) {
      continue
    }
    return candidate
  }
  return null
}

export function extractEmployerFromHtml(
  html: string,
  options: { title?: string; fallbackCompany?: string; url?: string } = {}
): { company: string; companyDomain?: string } {
  const json = parseJobPostingJsonLd(html)
  if (
    json?.company &&
    !isUnknownCompany(json.company) &&
    !isJobBoardName(json.company) &&
    !isTeamOrDepartmentName(json.company, options.title)
  ) {
    let companyDomain: string | undefined
    const orgUrl =
      html.match(/"hiringOrganization"\s*:\s*\{[^}]*?"url"\s*:\s*"([^"]+)"/i)?.[1] ||
      html.match(/"hiringOrganization"\s*:\s*\{[^}]*?"sameAs"\s*:\s*"([^"]+)"/i)?.[1]
    if (orgUrl) {
      try {
        companyDomain = new URL(orgUrl).hostname.replace(/^www\./i, '')
      } catch {
        // ignore
      }
    }
    return { company: json.company, companyDomain }
  }

  const og = extractOgSiteName(html)
  if (og) return { company: og }

  const fromText = extractEmployerFromText(html.replace(/<[^>]+>/g, ' '), options.title)
  if (fromText && !isJobBoardName(fromText) && !isTeamOrDepartmentName(fromText, options.title)) {
    return { company: fromText }
  }

  if (options.url) {
    const fromIntern = employerFromInternSgUrl(options.url)
    if (fromIntern) return { company: fromIntern }
  }

  if (
    !isUnknownCompany(options.fallbackCompany) &&
    !isJobBoardName(options.fallbackCompany) &&
    !isTeamOrDepartmentName(options.fallbackCompany, options.title)
  ) {
    return { company: String(options.fallbackCompany).trim() }
  }
  return { company: '' }
}
