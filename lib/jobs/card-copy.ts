import { cleanListingText, stripHtml } from './listing-text'
import { extractListingContent, scoreAndKeepSentences } from './listing-extract'
import { normalizeUrl } from './match-schema'

const NAV_BOILER =
  /\b(?:for recruiters|for employers|sign in|log in|create account|posted\s+\d+|apply now|share this job|save job|similar jobs|jobs you may like|related jobs)\b/gi

export interface CardFacts {
  dates: string[]
  location?: string
  requirements: string[]
}

export interface CardCopy {
  summary: string
  facts: CardFacts
  full: string
}

function dropRepeatedTitle(text: string, title: string): string {
  const trimmedTitle = title.trim()
  if (!trimmedTitle) return text
  const escaped = trimmedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(`(?:${escaped}\\s*[|·.\\-–—:]?\\s*){2,}`, 'gi'), `${trimmedTitle}. `)
}

function extractFacts(text: string, location?: string): CardFacts {
  const dates: string[] = []
  const dateMatch = text.match(
    /\b(?:posted|deadline|apply by|closes?|start(?:s|ing)?)\b[:\s]+[^.!?\n]{3,40}/gi
  )
  if (dateMatch) dates.push(...dateMatch.slice(0, 2).map((bit) => bit.trim()))
  const duration = text.match(/\b\d+\s*[-–]?\s*\d*\s*(?:month|week)s?\b/i)
  if (duration) dates.push(duration[0])

  const requirements: string[] = []
  const reqBlock = text.match(
    /(?:requirements|you (?:should|must) have|what we.?re looking for)\b[:\s]+([\s\S]{20,400}?)(?=\b(?:benefits|about us|how to apply|$))/i
  )
  if (reqBlock?.[1]) {
    for (const bit of reqBlock[1].split(/[.;\n•·]/)) {
      const line = bit.replace(/^[\s\-–]+/, '').trim()
      if (line.length >= 8 && line.length <= 80) requirements.push(line)
      if (requirements.length >= 4) break
    }
  }
  return {
    dates,
    location: location?.trim() || undefined,
    requirements,
  }
}

export function buildCardCopy(input: {
  title?: string
  details?: string
  location?: string
}): CardCopy {
  const raw = stripHtml(input.details || '', { preserveBreaks: true })
  const withoutNav = dropRepeatedTitle(raw.replace(NAV_BOILER, ' '), input.title || '')
  const extracted =
    extractListingContent(withoutNav, { snippet: withoutNav, title: input.title }).description ||
    scoreAndKeepSentences(cleanListingText(withoutNav), 3) ||
    cleanListingText(withoutNav)
  let summary = scoreAndKeepSentences(extracted, 3) || extracted.slice(0, 280)
  const title = (input.title || '').trim()
  if (title && summary.replace(/\s+/g, ' ').toLowerCase() === title.toLowerCase()) {
    summary = ''
  }
  const full = cleanListingText(withoutNav).slice(0, 2_000)
  return {
    summary: summary.trim(),
    facts: extractFacts(withoutNav, input.location),
    full: full.trim(),
  }
}

export function listingSourceLabel(input: {
  source?: string
  url?: string
  company?: string
}): { kind: 'jobicy' | 'adzuna' | 'jooble' | 'web'; host?: string } {
  const source = (input.source || '').toLowerCase()
  if (source === 'jobicy' || source === 'adzuna' || source === 'jooble') {
    return { kind: source }
  }
  try {
    const host = new URL(input.url || '').hostname.replace(/^www\./i, '')
    if (host) return { kind: 'web', host }
  } catch {
    // ignore
  }
  return { kind: 'web' }
}

export function sameRoleKey(title: string, company: string): string {
  return `${title.replace(/\s*[|·].*$/, '').replace(/\s+/g, ' ').trim().toLowerCase()}|${company.trim().toLowerCase()}`
}

export function normalizeListingUrl(url: string): string {
  try {
    const parsed = new URL(url.trim())
    parsed.hash = ''
    parsed.search = ''
    let path = parsed.pathname.replace(/\/+$/, '') || '/'
    // Drop tracking-ish trailing segments that still point at the same job.
    path = path.replace(/\/(?:amp)$/i, '')
    return `${parsed.protocol}//${parsed.hostname.replace(/^www\./i, '').toLowerCase()}${path}`.toLowerCase()
  } catch {
    return normalizeUrl(url).toLowerCase()
  }
}

export function dedupeMatchCards<T extends { title: string; company: string; url: string }>(
  items: T[]
): T[] {
  const seenUrl = new Set<string>()
  const seenRole = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const urlKey = normalizeListingUrl(item.url)
    const roleKey = sameRoleKey(item.title, item.company)
    if (seenUrl.has(urlKey) || seenRole.has(roleKey)) continue
    seenUrl.add(urlKey)
    seenRole.add(roleKey)
    out.push(item)
  }
  return out
}
