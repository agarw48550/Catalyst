import { generateWithFallback } from '@/lib/ai/gemini'
import { searchDuckDuckGo } from '@/lib/search/duckduckgo'
import { searchTavily } from '@/lib/search/tavily'
import { repairGluedWords } from './listing-text'
import type { JobPoll } from './poll'
import { companyDomain, companyInitial } from './company-logo'
import {
  adultizeEvidenceText,
  seedToOutreachCompany,
  selectOutreachSeeds,
  type OutreachEvidenceScope,
  type OutreachSeed,
} from './outreach-seeds'

export interface OutreachEvidence {
  title: string
  url: string
  snippet: string
  scope?: OutreachEvidenceScope
}

export interface OutreachCompany {
  company: string
  companyDomain?: string
  whyFits: string
  evidence: OutreachEvidence
  contact: {
    kind: 'email' | 'page'
    value: string
    /** Present only when the address was copied from a sourced org page. */
    sourcedFromUrl?: string
  }
  interests: string
}

const PERSONAL_EMAIL =
  /^(?!.*(?:careers?|jobs?|hr|hello|info|contact|internships?|recruit(?:ing|ment)?|talent|apply|opportunities)@)[a-z0-9._%+-]+@(?:gmail|yahoo|hotmail|outlook|icloud|me|proton)\./i

const PUBLIC_EMAIL =
  /\b([a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,})\b/gi

const CONTACT_PAGE =
  /https?:\/\/[^\s"'<>]+(?:contact|careers?|jobs?|about|internship|work-with|join|students?)[^\s"'<>]*/i

/** Aggregators and blog-mills must never be the primary evidence URL. */
export const OUTREACH_AGGREGATOR_HOST =
  /(?:linkedin|internsg|glassdoor|indeed|reddit|jobstreet|mycareersfuture|prosple|jora|targetjobs|techgig|brightnetwork|internshipglobal|efinancialcareers|university\.|gradconnection|gradsingapore|talent\.com|simplyhired|ziprecruiter|monster\.|careerjet|jooble|adzuna|jobicy|handshake|wayup|internships\.com|afterschool\.|youth\.gov)\./i

const SCHOOL_HOST =
  /(?:edu\.sg|moe\.gov|schools?\.|sch\.|poly\.|juniorcollege|jc\.edu|nus\.edu|ntu\.edu|smu\.edu|sutd\.edu|sit\.edu|yale-nus|nie\.edu)/i

const SCHOOL_OR_LETTER =
  /\b(?:principal(?:'s)? (?:letter|message)|teacher(?:'s)? email|MOE ECG|ECG centre|school newsletter|students? and parents|dear parents)\b/i

const YOUTH_HOSTING =
  /\b(?:work[\s-]?attachment|job[\s-]?shadow(?:ing)?|high[\s-]?school intern(?:ship)?|secondary(?: school)? students?|JC students?|IB students?|pre[\s-]?university|school holiday (?:intern|attachment|programme)|youth (?:attachment|internship|programme|stem)|student attachment)\b/i

const UNIVERSITY_ONLY =
  /\b(?:undergraduate(?:s)? only|university students? only|degree (?:holders?|required)|final[\s-]?year|penultimate year|bachelor(?:'s)? (?:degree|student)|masters? (?:degree|student))\b/i

const ORG_CONTACT_LOCAL =
  /^(?:careers?|jobs?|hr|hello|info|contact|internships?|recruit(?:ing|ment)?|talent|apply|opportunities|workexperience|attachments?)@/i

const GENERIC_SCRAPE_NAME =
  /^(?:national university|university|college|institute|the company|organisation|organization|employer|see listing)$/i

function looksLikeUrlSlug(name: string): boolean {
  const compact = name.replace(/\s+/g, '').trim()
  if (!compact) return true
  // Single-letter host brands (g.co → "G") are never usable org names.
  if (compact.length < 2) return true
  if (
    /^(?:see listing|unknown|company|linkedin|glassdoor|indeed|isomer|tracker|ecg|moe|blocktech)$/i.test(
      compact
    )
  ) {
    return true
  }
  if (/(?:sec|jc|poly|edu)$/i.test(compact) && !/\s/.test(name) && compact.length <= 28) {
    return true
  }
  if (/^[a-z0-9-]{2,18}$/.test(name)) return true
  return false
}

export const OUTREACH_TIME_BUDGET_MS = 28_000
export const OUTREACH_AI_TIMEOUT_MS = 10_000
export const OUTREACH_SEARCH_TIMEOUT_MS = 7_000
export const OUTREACH_TARGET_COUNT = 8

function cleanJson(text: string): string {
  let cleaned = text.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
  }
  const first = cleaned.indexOf('{')
  const last = cleaned.lastIndexOf('}')
  if (first !== -1 && last > first) cleaned = cleaned.slice(first, last + 1)
  return cleaned
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function searchWeb(query: string, max = 5, signal?: AbortSignal) {
  try {
    return await withTimeout(searchTavily(query, max), OUTREACH_SEARCH_TIMEOUT_MS, 'tavily')
  } catch {
    try {
      return await withTimeout(searchDuckDuckGo(query, max), OUTREACH_SEARCH_TIMEOUT_MS, 'duckduckgo')
    } catch {
      void signal
      return []
    }
  }
}

export function isSchoolOrTeacherEmail(value: string): boolean {
  const email = value.trim().toLowerCase()
  if (!email.includes('@')) return false
  const [local, domain = ''] = email.split('@')
  if (ORG_CONTACT_LOCAL.test(email)) return false
  if (/(?:moe\.gov\.sg|edu\.sg|schools?\.|sch\.|nie\.edu)/i.test(domain)) {
    if (/^[a-z]+\.[a-z]+(?:\.[a-z]+)?$/.test(local) || /^[a-z]{2,}\d{0,3}$/.test(local)) {
      return true
    }
    if (!ORG_CONTACT_LOCAL.test(`${local}@`)) return true
  }
  return false
}

export function isStaleOutreachEvidence(text: string, now = new Date()): boolean {
  const years = [...text.matchAll(/\b(20\d{2})\b/g)].map((m) => Number(m[1]))
  if (years.length === 0) return false
  const newest = Math.max(...years)
  return newest < now.getFullYear() - 2
}

export function hasYouthHostingEvidence(text: string): boolean {
  return YOUTH_HOSTING.test(text)
}

export function isUniversityOnlyAd(text: string): boolean {
  return UNIVERSITY_ONLY.test(text) && !YOUTH_HOSTING.test(text)
}

export function isExcludedOutreachSource(
  url: string,
  title: string,
  content: string,
  options: { age?: number | null } = {},
): boolean {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return true
  }
  if (OUTREACH_AGGREGATOR_HOST.test(host) || SCHOOL_HOST.test(host)) return true
  if (/isomer|user[-_ ]?content|tracker\.sg|ecg\./i.test(host)) return true
  const hay = `${title}\n${content}`
  if (SCHOOL_OR_LETTER.test(hay)) return true
  if (isStaleOutreachEvidence(hay)) return true
  if (isUniversityOnlyAd(hay)) return true
  const adult = options.age != null && options.age >= 18
  if (adult) {
    // Adults need intern / early-career evidence, not school-attachment wording.
    if (
      !/\b(?:intern(?:ship)?|early[\s-]?career|graduate|new[\s-]?grad|junior|entry[\s-]?level)\b/i.test(
        hay,
      )
    ) {
      return true
    }
    return false
  }
  // Web-discovered evidence must mention youth / work-attachment hosting.
  if (!hasYouthHostingEvidence(hay)) return true
  return false
}

export function normalizeEvidenceSnippet(text: string): string {
  return repairGluedWords(String(text || '').replace(/\s+/g, ' ')).trim()
}

export function resolveOutreachCompanyName(input: {
  title?: string
  url?: string
  content?: string
  claimed?: string | null
}): string {
  const claimed = String(input.claimed || '').replace(/\s+/g, ' ').trim()
  if (
    claimed &&
    claimed.length >= 2 &&
    !looksLikeUrlSlug(claimed) &&
    !SCHOOL_OR_LETTER.test(claimed) &&
    !GENERIC_SCRAPE_NAME.test(claimed)
  ) {
    return claimed
  }

  const hay = `${input.title || ''}\n${input.content || ''}`
  const patterns = [
    /\bat[ ]+([A-Z][\w&.’'-]+(?:[ ]+[A-Z][\w&.’'-]+){0,5})\b/,
    /\b([A-Z][\w&.’'-]+(?:[ ]+[A-Z][\w&.’'-]+){0,4})[ ]+(?:hosts?|offers?|runs?)[ ]+(?:a[ ]+)?(?:high[\s-]?school|secondary|JC|work[\s-]?attachment)/,
    /\bJoin[ ]+([A-Z][\w&.’'-]+(?:[ ]+[A-Z][\w&.’'-]+){0,4})\b/,
  ]
  for (const pattern of patterns) {
    const match = hay.match(pattern)
    const name = match?.[1]?.trim()
    if (!name || looksLikeUrlSlug(name) || SCHOOL_OR_LETTER.test(name) || GENERIC_SCRAPE_NAME.test(name)) {
      continue
    }
    if (
      /^(?:the|our|we|us|this|that|singapore|secondary|national|join|host|hosts|offer|offers)$/i.test(
        name
      )
    ) {
      continue
    }
    return name
  }

  try {
    const host = new URL(input.url || '').hostname.replace(/^www\./, '')
    const parts = host.split('.').filter(Boolean)
    const brand =
      parts.length >= 3 && /^(sg|uk|au|com|co|org|net|gov)$/i.test(parts[parts.length - 1])
        ? parts[parts.length - 2]
        : parts[0]
    if (!brand || brand.length < 2 || OUTREACH_AGGREGATOR_HOST.test(host) || SCHOOL_HOST.test(host)) {
      return ''
    }
    if (/^(edu|gov|sch|moe|ecg|www|isomer|tracker|careers)$/i.test(brand)) return ''
    if (looksLikeUrlSlug(brand) || GENERIC_SCRAPE_NAME.test(brand)) return ''
    const pretty = brand.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    // Reject single-letter org names such as "G" from g.co / g.com.
    if (pretty.replace(/\s+/g, '').length < 2) return ''
    return pretty
  } catch {
    return ''
  }
}

export function extractPublicContact(text: string, pageUrl?: string): OutreachCompany['contact'] | null {
  // Only keep an email that actually appears in the sourced page text — never invent careers@domain.
  const emails = [...text.matchAll(PUBLIC_EMAIL)].map((m) => m[1].toLowerCase())
  const publicEmail = emails.find(
    (email) => !PERSONAL_EMAIL.test(email) && !isSchoolOrTeacherEmail(email) && !isFabricatedOrPersonalEmail(email)
  )
  if (publicEmail) {
    return {
      kind: 'email',
      value: publicEmail,
      sourcedFromUrl: pageUrl && /^https?:\/\//i.test(pageUrl) ? pageUrl : undefined,
    }
  }

  const page = text.match(CONTACT_PAGE)?.[0] || pageUrl
  if (page && /^https?:\/\//i.test(page)) {
    try {
      const host = new URL(page).hostname.replace(/^www\./, '')
      if (OUTREACH_AGGREGATOR_HOST.test(host)) {
        return pageUrl && /^https?:\/\//i.test(pageUrl)
          ? { kind: 'page', value: pageUrl }
          : null
      }
    } catch {
      // fall through
    }
    return { kind: 'page', value: page.replace(/[),.;]+$/, '') }
  }
  return null
}

export function isFabricatedOrPersonalEmail(value: string): boolean {
  const email = value.trim().toLowerCase()
  if (!email.includes('@')) return false
  if (PERSONAL_EMAIL.test(email)) return true
  if (isSchoolOrTeacherEmail(email)) return true
  return /^(hr|careers|jobs)@example\./i.test(email) || /@email\.com$/i.test(email)
}

function singaporeHolidayHint(location: string): string {
  if (/\bsingapore\b|\bsg\b/i.test(location)) {
    return 'Prefer June or Nov–Dec school-holiday / work-attachment timing when mentioned.'
  }
  return 'Prefer short school-holiday or work-shadowing programmes when mentioned.'
}

function filterWebSources(
  gathered: Array<{ title: string; url: string; content: string }>,
  options: { age?: number | null } = {},
): Array<{ title: string; url: string; content: string }> {
  const unique = new Map<string, (typeof gathered)[0]>()
  for (const item of gathered) {
    if (isExcludedOutreachSource(item.url, item.title, item.content, options)) continue
    try {
      const host = new URL(item.url).hostname.replace(/^www\./, '').toLowerCase()
      if (!unique.has(host)) unique.set(host, item)
    } catch {
      // skip
    }
  }
  return [...unique.values()].slice(0, 10)
}

function companyKey(company: OutreachCompany): string {
  const domain = (company.companyDomain || '').replace(/^www\./, '').toLowerCase()
  if (domain) return `domain:${domain}`
  return `name:${company.company.replace(/\s+/g, ' ').trim().toLowerCase()}`
}

function withPreferredContact(company: OutreachCompany): OutreachCompany {
  // Emails must be sourced (appeared on a cited org page). Never keep guessed careers@ inboxes.
  const emailOk =
    company.contact.kind === 'email' &&
    company.contact.value.includes('@') &&
    !isFabricatedOrPersonalEmail(company.contact.value) &&
    Boolean(company.contact.sourcedFromUrl)
  const contact = emailOk
    ? company.contact
    : company.contact.kind === 'page' && /^https?:\/\//i.test(company.contact.value)
      ? company.contact
      : ({ kind: 'page', value: company.evidence.url } as const)
  return {
    ...company,
    contact,
    evidence: {
      ...company.evidence,
      snippet: normalizeEvidenceSnippet(company.evidence.snippet),
    },
  }
}

function mergeCompanies(primary: OutreachCompany[], extra: OutreachCompany[], limit: number): OutreachCompany[] {
  const seen = new Set<string>()
  const out: OutreachCompany[] = []
  for (const company of [...primary, ...extra]) {
    const key = companyKey(company)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(withPreferredContact(company))
    if (out.length >= limit) break
  }
  return out
}

/** Guarantee 6–10 cards by padding with curated SG hosts (stable order). */
export function ensureOutreachVolume(
  companies: OutreachCompany[],
  field: string,
  interests: string,
  limit = OUTREACH_TARGET_COUNT,
  location?: string | null,
  options: { age?: number | null } = {},
): OutreachCompany[] {
  const floor = Math.min(6, limit)
  const seeds = selectOutreachSeeds(field, interests, limit, location).map((seed) =>
    seedToOutreachCompany(seed, interests, { age: options.age }),
  )
  // Seeds first for stable volume; live/web results fill remaining slots without displacing seeds.
  const merged = mergeCompanies(seeds, companies, limit)
  if (merged.length >= floor) return merged
  return mergeCompanies(merged, seeds, limit)
}

function companyFromWebSource(
  source: { title: string; url: string; content: string },
  interests: string,
  options: { age?: number | null } = {},
): OutreachCompany | null {
  if (isExcludedOutreachSource(source.url, source.title, source.content, options)) return null
  const company = resolveOutreachCompanyName({
    title: source.title,
    url: source.url,
    content: source.content,
  })
  if (!company || GENERIC_SCRAPE_NAME.test(company)) return null
  const contact =
    extractPublicContact(source.content, source.url) || ({ kind: 'page', value: source.url } as const)
  if (contact.kind === 'email' && isFabricatedOrPersonalEmail(contact.value)) return null
  let host = ''
  try {
    host = new URL(source.url).hostname.replace(/^www\./, '')
  } catch {
    host = ''
  }
  if (OUTREACH_AGGREGATOR_HOST.test(host)) return null
  const adult = options.age != null && options.age >= 18
  const rawSnippet = normalizeEvidenceSnippet(source.content).slice(0, 220)
  return {
    company,
    companyDomain: host.includes('.') ? host : undefined,
    whyFits: adult
      ? `Public evidence they hire interns or early-career applicants related to ${interests}.`
      : `Public evidence that they host school / JC work attachments related to ${interests}.`,
    evidence: {
      title: (adult ? adultizeEvidenceText(source.title) : source.title).slice(0, 120),
      url: source.url,
      snippet: adult ? adultizeEvidenceText(rawSnippet) : rawSnippet,
    },
    contact,
    interests,
  }
}

export async function findOutreachCompanies(
  poll: JobPoll,
  options: {
    age: number
    interests?: string | null
    signal?: AbortSignal
    onPartial?: (companies: OutreachCompany[]) => void
    timeBudgetMs?: number
  } = { age: 16 }
): Promise<OutreachCompany[]> {
  const field = poll.field.trim()
  const location = (poll.location || '').trim() || 'Singapore'
  const interests = (options.interests || poll.skills || field).trim()
  const holiday = singaporeHolidayHint(location)
  const budgetMs = options.timeBudgetMs ?? OUTREACH_TIME_BUDGET_MS
  const deadline = Date.now() + budgetMs
  const remaining = () => Math.max(400, deadline - Date.now())

  const adult = options.age >= 18

  // (a) Seed immediately with curated local hosts so the UI never waits on empty research.
  const seeds = selectOutreachSeeds(field, interests, OUTREACH_TARGET_COUNT, location)
  let companies = ensureOutreachVolume(
    seeds.map((seed) => seedToOutreachCompany(seed, interests, { age: options.age })),
    field,
    interests,
    OUTREACH_TARGET_COUNT,
    location,
    { age: options.age },
  )
  options.onPartial?.(companies)

  if (options.signal?.aborted || Date.now() > deadline - 2_000) {
    return ensureOutreachVolume(companies, field, interests, OUTREACH_TARGET_COUNT, location, {
      age: options.age,
    })
  }

  // (b) Augment with web research — youth phrases for under-18, intern/early-career for adults.
  const siteQueries = seeds.slice(0, 4).map((seed: OutreachSeed) => {
    const host = seed.companyDomain.replace(/^www\./, '')
    return adult
      ? `site:${host} (intern OR internship OR "early career" OR graduate OR "new grad") ${field}`
      : `site:${host} ("work attachment" OR "job shadowing" OR "high school" OR "secondary school" OR JC OR "student attachment") ${field}`
  })
  const openQueries = [
    adult
      ? `"${location}" (internship OR "early career" OR "graduate programme") ${field} (Pte OR Ltd OR Technologies OR Bank OR Hospital) -site:linkedin.com -site:glassdoor. -site:indeed.`
      : `"${location}" ("work attachment" OR "job shadowing" OR "high school intern") ${field} (Pte OR Ltd OR Technologies OR Bank OR Hospital) -site:linkedin.com -site:glassdoor. -site:indeed. -site:internshipglobal.com -site:efinancialcareers.com`,
  ]

  const settled = await Promise.all(
    [...siteQueries, ...openQueries].map((query) => searchWeb(query, 4, options.signal))
  )
  const gathered = settled.flat().filter((result) => result.url && /^https?:\/\//i.test(result.url))
  const webSources = filterWebSources(
    gathered.map((result) => ({
      title: result.title || 'Source',
      url: result.url,
      content: result.content || '',
    })),
    { age: options.age },
  )

  const webCompanies = webSources
    .map((source) => companyFromWebSource(source, interests, { age: options.age }))
    .filter((row): row is OutreachCompany => Boolean(row))

  // Keep curated seeds first; append web discoveries without shrinking the seed floor.
  companies = ensureOutreachVolume(
    mergeCompanies(companies, webCompanies, OUTREACH_TARGET_COUNT + 4),
    field,
    interests,
    OUTREACH_TARGET_COUNT,
    location,
    { age: options.age },
  )
  options.onPartial?.(companies)

  if (
    webSources.length === 0 ||
    Date.now() > deadline - 1_500 ||
    options.signal?.aborted ||
    companies.length >= OUTREACH_TARGET_COUNT
  ) {
    return ensureOutreachVolume(companies, field, interests, OUTREACH_TARGET_COUNT, location, {
      age: options.age,
    })
  }

  const audience = adult
    ? `${options.age}-year-old early-career applicant looking for internships or junior roles`
    : `${options.age}-year-old secondary/JC/IB student looking for short work attachments or job shadowing`
  const evidenceHint = adult
    ? 'One short line about intern or early-career hiring'
    : 'One short line about hosting school / JC students'
  const prompt = `You help a ${audience} in ${location}.

INTERESTS: ${interests}
FIELD: ${field}
${holiday}

Already shortlisted (do not duplicate):
${companies.map((c) => `- ${c.company}`).join('\n')}

WEB EVIDENCE (company domains only — never invent emails or aggregator pages):
${webSources
  .map((s, i) => `[${i + 1}] ${s.title}\nURL: ${s.url}\n${s.content.slice(0, 420)}`)
  .join('\n\n')}

Return ONLY JSON:
{
  "companies": [
    {
      "company": "Brand company name from the organisation's own site",
      "companyDomain": "example.com",
      "whyFits": "One sentence",
      "evidenceTitle": "Short label",
      "evidenceUrl": "https://... one of the URLs above",
      "evidenceSnippet": "${evidenceHint}",
      "contactKind": "email" | "page",
      "contactValue": "public careers email or careers/contact URL on the same org"
    }
  ]
}

Rules:
- Add at most 4 extra companies.
- Evidence URL must be on the company's own domain, never an aggregator.
- Skip university-only summer ads.
- ${adult ? 'Prefer intern / graduate / early-career evidence; do not cite school-student programmes.' : 'Skip anything without youth / work-attachment wording.'}`

  try {
    const ai = await withTimeout(
      generateWithFallback({ prompt, maxTokens: 1600, temperature: 0.25, expectJson: true }),
      Math.min(OUTREACH_AI_TIMEOUT_MS, remaining()),
      'outreach-ai'
    )
    const parsed = JSON.parse(cleanJson(ai.text)) as {
      companies?: Array<{
        company?: string
        companyDomain?: string | null
        whyFits?: string
        evidenceTitle?: string
        evidenceUrl?: string
        evidenceSnippet?: string
        contactKind?: string
        contactValue?: string
      }>
    }
    const allowedUrls = new Set(webSources.map((s) => s.url))
    const fromAi: OutreachCompany[] = []
    for (const raw of parsed.companies || []) {
      const evidenceUrl = String(raw.evidenceUrl || '').trim()
      if (!evidenceUrl || !allowedUrls.has(evidenceUrl)) continue
      const source = webSources.find((s) => s.url === evidenceUrl)!
      if (isExcludedOutreachSource(evidenceUrl, source.title, source.content)) continue
      const company = resolveOutreachCompanyName({
        claimed: raw.company,
        title: source.title,
        url: evidenceUrl,
        content: `${source.content}\n${raw.evidenceSnippet || ''}`,
      })
      if (!company || GENERIC_SCRAPE_NAME.test(company)) continue
      let contact: OutreachCompany['contact'] | null = null
      const claimed = String(raw.contactValue || '').trim()
      if (raw.contactKind === 'email' && claimed.includes('@') && !isFabricatedOrPersonalEmail(claimed)) {
        // Require the address to appear in the cited source text — never invent it.
        if (source.content.toLowerCase().includes(claimed.toLowerCase())) {
          contact = {
            kind: 'email',
            value: claimed.toLowerCase(),
            sourcedFromUrl: evidenceUrl,
          }
        }
      }
      if (!contact && /^https?:\/\//i.test(claimed)) {
        try {
          const host = new URL(claimed).hostname.replace(/^www\./, '')
          if (!OUTREACH_AGGREGATOR_HOST.test(host)) contact = { kind: 'page', value: claimed }
        } catch {
          // ignore
        }
      }
      if (!contact) {
        contact = extractPublicContact(source.content, evidenceUrl) || {
          kind: 'page',
          value: evidenceUrl,
        }
      }
      const domain =
        (raw.companyDomain && String(raw.companyDomain).replace(/^www\./, '')) ||
        companyDomain({ company, companyDomain: raw.companyDomain, url: evidenceUrl }) ||
        undefined
      const whyFitsRaw = String(raw.whyFits || `Fits your interest in ${interests}.`).slice(0, 280)
      const titleRaw = String(raw.evidenceTitle || source.title).slice(0, 120)
      const snippetRaw = normalizeEvidenceSnippet(raw.evidenceSnippet || source.content).slice(0, 220)
      fromAi.push({
        company,
        companyDomain: domain || undefined,
        whyFits: adult ? adultizeEvidenceText(whyFitsRaw) : whyFitsRaw,
        evidence: {
          title: adult ? adultizeEvidenceText(titleRaw) : titleRaw,
          url: evidenceUrl,
          snippet: adult ? adultizeEvidenceText(snippetRaw) : snippetRaw,
        },
        contact,
        interests,
      })
    }
    companies = ensureOutreachVolume(
      mergeCompanies(companies, fromAi, OUTREACH_TARGET_COUNT + 4),
      field,
      interests,
      OUTREACH_TARGET_COUNT,
      location,
      { age: options.age },
    )
  } catch {
    // Seeds + heuristic web results are enough.
  }

  companies = ensureOutreachVolume(companies, field, interests, OUTREACH_TARGET_COUNT, location, {
    age: options.age,
  })
  options.onPartial?.(companies)
  return companies
}

export function outreachInitial(company: string): string {
  return companyInitial(company)
}
