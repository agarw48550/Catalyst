/** Guess employer name from common title patterns when JSON-LD is missing. */

const SEE_LISTING = /^see listing$/i
const PLACEHOLDER_COMPANY = /^(?:company|unknown|n\/?a|employer on listing)$/i

export function isUnknownCompany(value: string | null | undefined): boolean {
  const trimmed = (value || '').trim()
  return !trimmed || SEE_LISTING.test(trimmed) || PLACEHOLDER_COMPANY.test(trimmed)
}

export function companyFromTitle(title: string): string | null {
  const cleaned = title.replace(/\s+/g, ' ').trim()
  if (!cleaned) return null

  const patterns = [
    /\bat\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
    /\s[-–—|·]\s+([A-Z][\w&.\'\-]+(?:\s+[A-Z][\w&.\'\-]+){0,4})\s*$/,
    /\(([^)]{2,60})\)\s*$/,
  ]
  for (const pattern of patterns) {
    const match = cleaned.match(pattern)
    const candidate = match?.[1]?.trim()
    if (!candidate) continue
    if (/internship|graduate|software|engineering|analyst|intern|remote|full[\s-]?time/i.test(candidate)) {
      continue
    }
    if (candidate.length >= 2) return candidate
  }
  return null
}

export function resolveCompanyName(input: {
  company?: string | null
  title?: string | null
  extracted?: string | null
}): string {
  if (!isUnknownCompany(input.extracted)) return String(input.extracted).trim()
  if (!isUnknownCompany(input.company)) return String(input.company).trim()
  return companyFromTitle(input.title || '') || ''
}
