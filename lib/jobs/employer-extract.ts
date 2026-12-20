import { parseJobPostingJsonLd } from './listing-extract'
import { isJobBoardName, isTeamOrDepartmentName, isUnknownCompany } from './company-from-title'

const ROLE_WORDS =
  /\b(?:intern(?:ship)?|graduate|software|engineering|engineer|analyst|developer|designer|manager|assistant|associate|remote|full[\s-]?time|part[\s-]?time)\b/i

export function extractOgSiteName(html: string): string | null {
  const match =
    html.match(/<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i)?.[1]
  let value = match?.trim()
  if (
    !value ||
    isJobBoardName(value) ||
    /^(?:targetjobs|indeed|linkedin|linked\s*in|glassdoor|techgig|prosple|jora|internsg|mycareersfuture)$/i.test(
      value
    ) ||
    /targetjobs|indeed|linked\s*in|linkedin|glassdoor|techgig|prosple|jora|internsg/i.test(value)
  ) {
    return null
  }
  value = value.replace(/\s+(?:careers?|jobs?|hiring|recruiting)\s*$/i, '').trim()
  return value || null
}

function titleCaseSlug(slug: string): string {
  const spaced = slug.replace(/[-_]+/g, ' ').trim()
  if (!spaced) return ''
  if (!spaced.includes(' ') && spaced.length <= 4) return spaced.toUpperCase()
  return spaced.replace(/\b\w/g, (char) => char.toUpperCase())
}

const GLASSDOOR_ROLE_TOKEN =
  /^(?:intern(?:ship)?|software|engineer(?:ing)?|developer|designer|analyst|marketing|graduate|assistant|associate|manager|specialist|coordinator|executive|senior|junior|entry|level|remote|singapore|india|netherlands|holland|full|part|time|job|listing|summer|winter|spring|autumn|fall|cloud|storage|platform|ads|labs?|research|group|services?|20\d{2}|\d{2})$/i

const INTERNSG_ROLE_START =
  /^(?:software|marketing|product|graphic|business|video|data|interior|full|part|senior|junior|entry|design|engineering|engineer|developer|designer|analyst|intern|internship|graduate|trainee|assistant|associate|manager|specialist|coordinator|executive|development|editing|content|architecture|short|form)$/i

/** Company slug from an InternSG /job/<company>-<role>[-n]/ path segment. */
export function companySlugFromInternSgJob(jobSlug: string): string {
  let slug = jobSlug.replace(/-\d+$/i, '')
  const throughLegal = slug.match(/^(.*?-(?:pte-ltd|pte|ltd|llc|inc|llp))(?:-|$)/i)
  if (throughLegal) return throughLegal[1]

  const tokens = slug.split(/[-_]+/).filter(Boolean)
  const companyTokens: string[] = []
  for (const token of tokens) {
    if (companyTokens.length > 0 && INTERNSG_ROLE_START.test(token)) break
    companyTokens.push(token)
  }
  return (companyTokens.length > 0 ? companyTokens : tokens).join('-')
}

/** Parse employer from InternSG /job/<company>-<role>/ or /company/<slug>/ URLs. */
export function employerFromInternSgUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase()
    if (!/internsg\.com$/i.test(host)) return null
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    const companyIdx = parts.findIndex((part) => /^compan(?:y|ies)$/i.test(part))
    if (companyIdx >= 0) {
      const slug = parts[companyIdx + 1]
      if (!slug || /^(?:jobs?|internships?|search|about|login|register)$/i.test(slug)) return null
      const name = formatInternSgCompany(slug.split(/[-_]+/).filter(Boolean))
      if (name.length < 2 || ROLE_WORDS.test(name)) return null
      return name
    }

    // /job/aid-pte-ltd-product-design-intern-61/ → Aid Pte. Ltd.
    // /job/lucky-enterprises-singapore-pte-ltd-graphic-product-design-intern/
    //   → Lucky Enterprises Singapore Pte. Ltd.
    const jobIdx = parts.findIndex((part) => /^jobs?$/i.test(part))
    const jobSlug = jobIdx >= 0 ? parts[jobIdx + 1] : null
    if (!jobSlug) {
      const legacy = parts[0]
      if (!legacy || /^(?:jobs?|internships?|search|about|login|register)$/i.test(legacy)) return null
      const name = formatInternSgCompany(legacy.split(/[-_]+/).filter(Boolean))
      if (name.length < 2 || ROLE_WORDS.test(name)) return null
      return name
    }

    const tokens = companySlugFromInternSgJob(jobSlug).split(/[-_]+/).filter(Boolean)
    if (tokens.length === 0) return null
    const name = formatInternSgCompany(tokens)
    if (name.length < 2 || ROLE_WORDS.test(name) || isJobBoardName(name)) return null
    return name
  } catch {
    return null
  }
}

function formatInternSgCompany(tokens: string[]): string {
  if (tokens.length === 0) return ''
  const formatted = tokens.map((token, index, all) => {
    const lower = token.toLowerCase()
    if (lower === 'pte') return 'Pte.'
    if (lower === 'ltd') return 'Ltd.'
    if (lower === 'llc' || lower === 'llp' || lower === 'plc') return lower.toUpperCase()
    if (lower === 'inc') return 'Inc.'
    if (all.length === 1 && token.length <= 4) return token.toUpperCase()
    return token.replace(/\b\w/g, (char) => char.toUpperCase())
  })
  return formatted
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\bPte\b\.?/gi, 'Pte.')
    .replace(/\bLtd\b\.?/gi, 'Ltd.')
}

/** Parse employer from LinkedIn job view slugs / query when the board name leaked into company. */
export function employerFromLinkedInUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (!/(?:^|\.)linkedin\.com$/i.test(host)) return null

    const currentCompany = parsed.searchParams.get('currentCompany') || parsed.searchParams.get('f_C')
    if (currentCompany && !/^\d+$/.test(currentCompany) && !isJobBoardName(currentCompany)) {
      const named = titleCaseSlug(currentCompany)
      if (named.length >= 2 && !ROLE_WORDS.test(named)) return named
    }

    const parts = parsed.pathname.split('/').filter(Boolean)
    const viewIdx = parts.findIndex((part) => /^view$/i.test(part))
    const slug = viewIdx >= 0 ? parts[viewIdx + 1] : null
    if (!slug) return null

    const withoutId = slug.replace(/-\d{4,}(?:\?.*)?$/i, '')
    const atMatch = withoutId.match(/^(?:.+?)-at-([a-z0-9-]+)$/i)
    if (atMatch?.[1]) {
      const name = titleCaseSlug(atMatch[1])
      if (name.length >= 2 && !ROLE_WORDS.test(name) && !isJobBoardName(name)) return name
    }

    // Fallback: trailing brand tokens before a numeric id, skipping role words.
    const tokens = withoutId.split(/[-_]+/).filter(Boolean)
    const companyTokens: string[] = []
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const token = tokens[i]
      if (GLASSDOOR_ROLE_TOKEN.test(token) || /^(?:at|and|the|for|in|of)$/i.test(token)) {
        if (companyTokens.length > 0) break
        continue
      }
      companyTokens.unshift(token)
      if (companyTokens.length >= 3) break
    }
    if (companyTokens.length === 0) return null
    const name = sanitizeSlugCompany(titleCaseSlug(companyTokens.join('-')))
    if (!name || ROLE_WORDS.test(name) || isJobBoardName(name)) return null
    return name
  } catch {
    return null
  }
}

function sanitizeSlugCompany(name: string): string | null {
  let cleaned = name.replace(/\s+/g, ' ').trim()
  if (!cleaned || cleaned.length < 2) return null
  if (/^(?:summer|winter|spring|autumn|fall)\s+'?\d{2,4}\b/i.test(cleaned)) return null
  if (/\b(?:summer|winter|spring|autumn|fall)\s+'?\d{2,4}\b/i.test(cleaned)) return null
  if (/^(?:singapore|india|netherlands|holland|remote)$/i.test(cleaned)) return null
  const tokens = cleaned.split(/\s+/).filter(Boolean)
  if (
    tokens.length >= 3 &&
    tokens[0].toLowerCase() === tokens[tokens.length - 1].toLowerCase() &&
    tokens.slice(1, -1).every((token) =>
      /^(?:cloud|storage|platform|ads|labs?|research|group|services?)$/i.test(token)
    )
  ) {
    cleaned = tokens[0]
  }
  // Drop trailing country tokens left on brand slugs.
  cleaned = cleaned
    .replace(/\s+(?:netherlands|holland|singapore|india)$/i, '')
    .replace(/^(?:summer|winter|spring|autumn|fall)\s+'?\d{2,4}\s+/i, '')
    .trim()
  if (!cleaned || cleaned.length < 2) return null
  return cleaned
}

/** Parse employer from Glassdoor job-listing slugs such as marketing-intern-ncs-JV_…. */
export function employerFromGlassdoorUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (!/glassdoor\./i.test(host)) return null
    const segment =
      parsed.pathname.match(/\/(?:job-listing|Job)\/([^/?#]+)/i)?.[1] ||
      parsed.pathname.split('/').filter(Boolean).pop() ||
      ''
    const beforeJv = segment.split(/-JV_/i)[0] || segment
    const tokens = beforeJv.split(/[-_]+/).filter(Boolean)
    if (tokens.length === 0) return null
    const companyTokens: string[] = []
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const token = tokens[i]
      if (GLASSDOOR_ROLE_TOKEN.test(token)) {
        // Skip trailing season/country/year tokens; stop once a brand token was kept.
        if (companyTokens.length > 0) break
        continue
      }
      companyTokens.unshift(token)
      if (companyTokens.length >= 3) break
    }
    if (companyTokens.length === 0) return null
    const name = sanitizeSlugCompany(titleCaseSlug(companyTokens.join('-')))
    if (!name || ROLE_WORDS.test(name) || isJobBoardName(name)) return null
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
    const fromGlassdoor = employerFromGlassdoorUrl(options.url)
    if (fromGlassdoor) return { company: fromGlassdoor }
    const fromIntern = employerFromInternSgUrl(options.url)
    if (fromIntern) return { company: fromIntern }
    const fromLinkedIn = employerFromLinkedInUrl(options.url)
    if (fromLinkedIn) return { company: fromLinkedIn }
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
