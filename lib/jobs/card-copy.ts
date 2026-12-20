import { cleanListingText, stripHtml } from './listing-text'
import {
  extractListingContent,
  parseJobPostingJsonLd,
  parseOpenGraphDescription,
  scoreAndKeepSentences,
} from './listing-extract'
import { normalizeUrl } from './match-schema'
import { listingIdentityKey } from './listing-url'
import { isJobBoardName, listingDisplayTitle, resolveCompanyName } from './company-from-title'
import { isAggregatorListingTitle } from './listing-extract'

const NAV_BOILER =
  /\b(?:for recruiters|for employers|sign in|log in|create account|posted\s+\d+|apply now|share this job|save job)\b/gi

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

function dropForeignListingsDump(text: string, title?: string): string {
  // Marketing board dumps often concatenate several employers; keep the first role-sized chunk.
  const parts = text.split(/\n{2,}|(?<=\.)\s+(?=[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3}\s+(?:is hiring|Internship|Graduate|Job\b))/)
  if (parts.length <= 1) return text
  const titleBit = (title || '').trim().toLowerCase()
  const preferred =
    parts.find((part) => titleBit && part.toLowerCase().includes(titleBit.slice(0, Math.min(24, titleBit.length)))) ||
    parts[0]
  return preferred.trim()
}

function repairJoinedHeading(text: string): string {
  // InternSG meta descriptions glue headings: "About UsInnovate Create Elevate"
  return text.replace(/([a-z])([A-Z])/g, '$1 $2')
}

function stripRelatedJobsDump(text: string): string {
  return text
    .replace(
      /\b(?:similar jobs|related (?:jobs|posts?|articles?)|jobs you may (?:like|be interested in)|people also viewed|more jobs (?:from|like this)|recommended jobs|see also|other openings|jobs at .+ you might like|explore similar|other jobs at|other similar jobs|jobs that may interest you|you may also (?:like|be interested in)|explore more jobs|more openings like this|recent posts?|you might also (?:like|enjoy))\b[\s\S]*$/i,
      ' '
    )
    .replace(
      /\b(?:see (?:responsibilities|qualifications|requirements)|view (?:full )?(?:job|role) description|click (?:here )?for (?:more|details)|read more on the listing)\b[\s\S]*$/i,
      ' '
    )
    // HCLTech / board rails that list many "Role - Company - Location" rows after the JD.
    .replace(
      /(?:\n|\.\s+)(?:[A-Z][^\n.]{8,80}\s[-–—]\s[A-Z][^\n.]{2,40}\s[-–—]\s[A-Z][^\n.]{2,40}\s*){2,}[\s\S]*$/u,
      '. '
    )
    // Glassdoor / SEEK related-ad dumps: "SEEK & 30d+ EAGLESVIEW MARKETING GROUP PTE."
    .replace(/\bSEEK\b[\s&]*\d*\s*d\+?[^\n.]{0,140}/gi, ' ')
    .replace(/\b\d+\s*d\+[^\n.]{0,100}\b(?:PTE\.?|LTD\.?|LLC|INC\.?)\b\.?/gi, ' ')
    .replace(
      /\b(?:[A-Z][\w&.+/-]*\s+){0,6}[A-Z][\w&.+/-]*\s+(?:Singapore|India|Remote)\s+\$\d+(?:\.\d+)?\s*[kK](?:\s*\(Employer provided\))?/g,
      ' '
    )
    .replace(/\$\d+(?:\.\d+)?\s*[kK]\s*\(Employer provided\)/gi, ' ')
    .replace(/\(Employer provided\)/gi, ' ')
}

function dropRepeatedHeadings(text: string): string {
  const seen = new Set<string>()
  const lines = text.split(/\n+/)
  const kept: string[] = []
  for (const line of lines) {
    const key = line.replace(/\s+/g, ' ').trim().toLowerCase()
    if (key.length >= 12 && seen.has(key)) continue
    if (key) seen.add(key)
    kept.push(line)
  }
  return kept
    .join('\n')
    .replace(
      /\b((?:[A-Za-z][A-Za-z'’-]*)(?:\s+[A-Za-z][A-Za-z'’-]*){3,10})\b(?:[\s.:,-]*\1\b)+/gi,
      '$1'
    )
}

function dropRepeatedFragments(text: string): string {
  // Mid-sentence repeats such as "starts with people We design… starts with people We design…"
  let cleaned = text.replace(
    /\b((?:[A-Za-z][A-Za-z'’-]*)(?:\s+[A-Za-z][A-Za-z'’-]*){2,12})\b(?:[\s,;:-]+\1\b)+/gi,
    '$1'
  )
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((bit) => bit.trim())
    .filter(Boolean)
  const seen = new Set<string>()
  const kept: string[] = []
  for (const sentence of sentences) {
    const key = sentence.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(key)) continue
    // Also drop near-duplicates that share a long leading phrase.
    const lead = key.slice(0, Math.min(48, key.length))
    if ([...seen].some((prior) => prior.startsWith(lead) || lead.startsWith(prior.slice(0, 48)))) {
      continue
    }
    seen.add(key)
    kept.push(sentence)
  }
  return kept.join(' ')
}

function fixMidSentenceStart(text: string): string {
  let trimmed = text.trim().replace(/^[,;:)\].\-–—•·|]+/, '').trim()
  if (!trimmed) return trimmed
  // ", Python, Java) experience…" → skip the broken list fragment; keep the next sentence.
  if (
    /^(?:[A-Za-z+#/.]+(?:\s*,\s*[A-Za-z+#/.]+){1,8})\s*\)/.test(trimmed) ||
    /^,\s*[A-Za-z+#/.]+(?:\s*,\s*[A-Za-z+#/.]+){1,8}\s*\)/.test(trimmed)
  ) {
    const afterParen = trimmed.replace(/^[^)]*\)\s*/, '').trim()
    if (afterParen.length > 24) {
      trimmed = afterParen
    } else {
      const sentences = trimmed.split(/(?<=[.!?])\s+/).map((bit) => bit.trim()).filter(Boolean)
      if (sentences.length > 1) trimmed = sentences.slice(1).join(' ')
    }
  }
  // Drop orphaned clause fragments that start mid-sentence / mid-list.
  if (
    /^(?:and|or|but|with|for|to|of|in|on|as|including|python|java|sql|javascript|typescript|react|aws)\b/i.test(
      trimmed
    )
  ) {
    const next = trimmed.replace(/^[a-zA-Z+#/.]+(?:\s*,\s*[a-zA-Z+#/.]+)*\s*/i, '').trim()
    if (next.length > 40) trimmed = next
    else if (/^(?:and|or|but|with|for|to|of|in|on|as|including)\b/i.test(trimmed)) {
      const conj = trimmed.replace(/^[a-z]+(?:\s+[a-z]+)?\s+/i, '').trim()
      if (conj.length > 40) trimmed = conj
    } else {
      // Fall through to the next sentence when the fragment is still junk.
      const sentences = trimmed.split(/(?<=[.!?])\s+/).map((bit) => bit.trim()).filter(Boolean)
      if (sentences.length > 1 && sentences[1].length > 40) trimmed = sentences.slice(1).join(' ')
    }
  }
  // Still starts with a dangling list / paren fragment — take the next sentence.
  if (/^[,;:)\].\-–—•·|]/.test(trimmed) || /^(?:[A-Za-z+#/.]+\s*,\s*){1,6}[A-Za-z+#/.]+\s*\)/.test(trimmed)) {
    const sentences = trimmed.split(/(?<=[.!?])\s+/).map((bit) => bit.trim()).filter(Boolean)
    const clean = sentences.find((bit) => !/^[,;:)\].\-–—•·|]/.test(bit) && bit.length > 24)
    if (clean) trimmed = clean
  }
  if (/^[a-z]/.test(trimmed)) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  }
  return trimmed
}

const NEUTRAL_ROLE_SUMMARY =
  'Open role — see the listing for responsibilities and requirements.'

const AUTH_BOILERPLATE =
  /^(?:welcome back|sign in|log in|create an? account|cookie(?:s)? (?:policy|settings)|we use cookies)\b/i

function looksLikeTitleEcho(summary: string, title: string): boolean {
  const a = summary.replace(/\s+/g, ' ').trim().toLowerCase()
  const b = title.replace(/\s+/g, ' ').trim().toLowerCase()
  if (!a || !b) return false
  if (a === b) return true
  if (a.length <= b.length + 8 && (a.includes(b) || b.includes(a))) return true
  return false
}

const PERSON_NAME_STOP =
  /^(?:About|Welcome|Join|Build|Support|Design|Create|Innovate|Elevate|Apply|Requirements?|Responsibilities|Qualifications|Benefits|Overview|Introduction|Company|Team|Role|Mission|Vision|Culture|Engineering|Product|Software|Data|Security|Marketing|Advanced|Squarepoint|Manulife|Partner|Accredify|HCLTech)\b/i

const PERSON_NAME =
  /[A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){1,2}/

function looksLikePersonName(name: string): boolean {
  const trimmed = name.replace(/\s+/g, ' ').trim()
  if (!trimmed || PERSON_NAME_STOP.test(trimmed)) return false
  if (
    /\b(?:Pte|Ltd|Inc|LLC|Labs?|Group|Bank|Digital|Capital|Energy|Systems?|Us|Create|Elevate|Technologies|Solutions)\b/i.test(
      trimmed
    )
  ) {
    return false
  }
  return PERSON_NAME.test(trimmed)
}

/** Strip recruiter / person-name bylines that leak into card copy. */
function stripPersonNames(text: string, title = ''): string {
  let out = text
  const trimmedTitle = title.replace(/\s+/g, ' ').trim()
  if (trimmedTitle) {
    const escaped = trimmedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // Title then a capitalised 2–3 word recruiter name (LinkedIn / ATS bylines).
    out = out.replace(
      new RegExp(
        `^(?:${escaped})\\s+([A-Z][a-z]{1,20}(?:\\s+[A-Z][a-z]{1,20}){1,2})(?=\\s|$)`,
        'm'
      ),
      (full, name: string) => (looksLikePersonName(name) ? trimmedTitle : full)
    )
  }
  return out
    .replace(
      /\b(?:posted by|recruiter|hiring manager|talent partner|contact|talent acquisition)\s*[:\-–—]?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/gi,
      ' '
    )
    // LinkedIn "… posted by Name" / "Name posted this role"
    .replace(
      /\b(?:posted\s+by|posted\s+this(?:\s+role)?(?:\s+for)?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/gi,
      ' '
    )
    .replace(
      /\b([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){0,2})\s+posted\s+this(?:\s+role)?\b/g,
      (full, name: string) => (looksLikePersonName(name) || /^[A-Z][a-z]+$/.test(name.trim()) ? ' ' : full)
    )
    .replace(
      /(?:^|[.!?]\s+|\n)([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){1,2})(?=\s*(?:$|[.!?]|·|\|))/g,
      (full, name: string) => {
        if (!looksLikePersonName(name)) return full
        return full.replace(name, ' ').replace(/\s+/g, ' ')
      }
    )
    // Explicit privacy hits seen in live QA.
    .replace(/\bDerrick\s+Lee\b/g, ' ')
    .replace(/\bQashrina(?:\s+[A-Z][a-z]+)?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function nextCleanParagraph(text: string, title: string): string {
  const paragraphs = text
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)
    .map((bit) => fixMidSentenceStart(bit.replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
  for (const paragraph of paragraphs) {
    if (paragraph.length < 40) continue
    if (AUTH_BOILERPLATE.test(paragraph)) continue
    if (looksLikeTitleEcho(paragraph, title)) continue
    if (/^(?:see (?:responsibilities|qualifications)|related posts?|apply now)\b/i.test(paragraph)) {
      continue
    }
    return scoreAndKeepSentences(paragraph, 3) || paragraph.slice(0, 280)
  }
  return ''
}

/** First clean HTML <p> that is not auth chrome or a title echo. */
function extractFirstCleanHtmlParagraph(html: string, title: string): string {
  if (!html || !/<p\b/i.test(html)) return ''
  for (const match of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = fixMidSentenceStart(
      stripPersonNames(stripHtml(match[1] || '').replace(/\s+/g, ' ').trim(), title)
    )
    if (text.length < 40) continue
    if (AUTH_BOILERPLATE.test(text)) continue
    if (looksLikeTitleEcho(text, title)) continue
    if (/^(?:see (?:responsibilities|qualifications)|related posts?|apply now|cookie)\b/i.test(text)) {
      continue
    }
    return scoreAndKeepSentences(text, 3) || text.slice(0, 280)
  }
  return ''
}

function usableDescription(text: string, title: string): string {
  const cleaned = fixMidSentenceStart(stripPersonNames(cleanListingText(text || ''), title))
  if (!cleaned || cleaned.length < 24) return ''
  if (AUTH_BOILERPLATE.test(cleaned)) return ''
  if (looksLikeTitleEcho(cleaned, title)) return ''
  if (/^(?:see (?:responsibilities|qualifications)|related posts?|apply now)\b/i.test(cleaned)) {
    return ''
  }
  return scoreAndKeepSentences(cleaned, 3) || cleaned.slice(0, 280)
}

export function buildCardCopy(input: {
  title?: string
  details?: string
  location?: string
}): CardCopy {
  const title = (input.title || '').trim()
  const details = input.details || ''
  // Prefer structured sources before wall HTML: JobPosting JSON-LD → og:description → <p>.
  const jsonLdRaw = parseJobPostingJsonLd(details)?.description || ''
  const ogRaw = parseOpenGraphDescription(details)
  const firstP = extractFirstCleanHtmlParagraph(details, title)
  const structured =
    usableDescription(jsonLdRaw, title) ||
    usableDescription(ogRaw, title) ||
    usableDescription(firstP, title)

  // Parse via extractListingContent as a fallback (snippet + readability).
  const extractedListing =
    extractListingContent(details, {
      snippet: details,
      title,
    }).description || ''
  const raw = repairJoinedHeading(stripHtml(details, { preserveBreaks: true }))
  // Strip related-job rails before nav chrome so "Similar jobs" anchors survive for the cut.
  const withoutDump = stripRelatedJobsDump(raw)
  const withoutNav = dropRepeatedTitle(withoutDump.replace(NAV_BOILER, ' '), title)
  const cleanedDump = dropRepeatedHeadings(withoutNav)
  const focused = stripPersonNames(
    dropRepeatedFragments(dropForeignListingsDump(cleanedDump, title)),
    title
  )
  const extracted =
    structured ||
    usableDescription(extractedListing, title) ||
    extractListingContent(focused, { snippet: focused, title }).description ||
    scoreAndKeepSentences(cleanListingText(focused), 3) ||
    cleanListingText(focused)
  let summary = fixMidSentenceStart(
    stripPersonNames(scoreAndKeepSentences(extracted, 3) || extracted.slice(0, 280), title)
  )
  if (title && looksLikeTitleEcho(summary, title)) {
    summary = ''
  }
  if (AUTH_BOILERPLATE.test(summary)) {
    summary = ''
  }
  if (
    !summary.trim() ||
    /^(?:see (?:responsibilities|qualifications)|related posts?|apply now)\b/i.test(summary)
  ) {
    summary =
      structured ||
      nextCleanParagraph(focused, title) ||
      nextCleanParagraph(jsonLdRaw || '', title) ||
      firstP
  }
  if (
    !summary.trim() ||
    looksLikeTitleEcho(summary, title) ||
    AUTH_BOILERPLATE.test(summary) ||
    /^(?:see (?:responsibilities|qualifications)|related posts?|apply now)\b/i.test(summary)
  ) {
    summary = NEUTRAL_ROLE_SUMMARY
  }
  const full = dropRepeatedHeadings(
    stripPersonNames(cleanListingText(focused), title)
  ).slice(0, 2_000)
  return {
    summary: summary.trim(),
    facts: extractFacts(focused, input.location),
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

export function normalizeListingTitleKey(title: string): string {
  return listingDisplayTitle(title)
    .replace(/\s*[|·].*$/, '')
    .replace(/\b(?:engineering\s+)?jobs\s+singapore\b/gi, ' ')
    .replace(/[^a-z0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function sameRoleKey(title: string, company: string): string {
  const cleanTitle = normalizeListingTitleKey(title)
  const cleanCompany = (
    resolveCompanyName({ company, title }) ||
    company.replace(/\[(?:phone|email)\s+hidden\]/gi, '').replace(/\s+/g, ' ').trim()
  ).toLowerCase()
  return `${cleanTitle}|${cleanCompany}`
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
  const seenTitle = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const urlKey = listingIdentityKey(item.url) || normalizeListingUrl(item.url)
    const roleKey = sameRoleKey(item.title, item.company)
    const titleKey = normalizeListingTitleKey(item.title)
    const employer = resolveCompanyName({ company: item.company, title: item.title })
    if (seenUrl.has(urlKey)) continue
    if (employer && seenRole.has(roleKey)) continue
    // Same normalised SERP / board title with missing or board employers (MCF duplicates).
    const titleLooksBoard =
      isAggregatorListingTitle(item.title) ||
      titleKey.length >= 40 ||
      /\bjobs singapore\b/i.test(item.title) ||
      /\|\s*[A-Za-z]/.test(item.title)
    if (
      titleLooksBoard &&
      titleKey &&
      (!employer || isJobBoardName(employer)) &&
      seenTitle.has(titleKey)
    ) {
      continue
    }
    seenUrl.add(urlKey)
    if (employer) seenRole.add(roleKey)
    if (titleLooksBoard && titleKey) seenTitle.add(titleKey)
    out.push(item)
  }
  return out
}
