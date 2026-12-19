import { parseJobPostingJsonLd } from './listing-extract'
import { isUnknownCompany } from './company-from-title'

const ROLE_WORDS =
  /\b(?:intern(?:ship)?|graduate|software|engineering|engineer|analyst|developer|designer|manager|assistant|associate|remote|full[\s-]?time|part[\s-]?time)\b/i

export function extractOgSiteName(html: string): string | null {
  const match =
    html.match(/<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i)?.[1]
  const value = match?.trim()
  if (!value || /targetjobs|indeed|linkedin|glassdoor|techgig|prosple|jora/i.test(value)) return null
  return value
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
  options: { title?: string; fallbackCompany?: string } = {}
): { company: string; companyDomain?: string } {
  const json = parseJobPostingJsonLd(html)
  if (json?.company && !isUnknownCompany(json.company)) {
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
  if (fromText) return { company: fromText }

  if (!isUnknownCompany(options.fallbackCompany)) {
    return { company: String(options.fallbackCompany).trim() }
  }
  return { company: '' }
}
