import { generateWithFallback } from '@/lib/ai/gemini'
import { searchDuckDuckGo } from '@/lib/search/duckduckgo'
import { searchTavily } from '@/lib/search/tavily'
import type { JobPoll } from './poll'
import { companyDomain, companyInitial } from './company-logo'

export interface OutreachEvidence {
  title: string
  url: string
  snippet: string
}

export interface OutreachCompany {
  company: string
  companyDomain?: string
  whyFits: string
  evidence: OutreachEvidence
  contact: {
    kind: 'email' | 'page'
    value: string
  }
  interests: string
}

const PERSONAL_EMAIL =
  /^(?!.*(?:careers?|jobs?|hr|hello|info|contact|internships?|recruit(?:ing|ment)?|talent|apply|opportunities)@)[a-z0-9._%+-]+@(?:gmail|yahoo|hotmail|outlook|icloud|me|proton)\./i

const PUBLIC_EMAIL =
  /\b([a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,})\b/gi

const CONTACT_PAGE =
  /https?:\/\/[^\s"'<>]+(?:contact|careers?|jobs?|about|internship|work-with|join)[^\s"'<>]*/i

const AGGREGATOR_HOST =
  /(?:linkedin|internsg|glassdoor|indeed|reddit|jobstreet|mycareersfuture|prosple|jora|targetjobs|techgig|brightnetwork)\./i

const SCHOOL_HOST =
  /(?:edu\.sg|moe\.gov|schools?\.|sch\.|poly\.|juniorcollege|jc\.edu|nus\.edu|ntu\.edu|smu\.edu|sutd\.edu|sit\.edu|yale-nus|nie\.edu)/i

const SCHOOL_OR_LETTER =
  /\b(?:principal(?:'s)? (?:letter|message)|teacher(?:'s)? email|MOE ECG|ECG centre|school newsletter|students? and parents|dear parents|IBDP)\b/i

const ORG_CONTACT_LOCAL =
  /^(?:careers?|jobs?|hr|hello|info|contact|internships?|recruit(?:ing|ment)?|talent|apply|opportunities|workexperience|attachments?)@/i

function looksLikeUrlSlug(name: string): boolean {
  const compact = name.replace(/\s+/g, '').trim()
  if (!compact) return true
  if (
    /^(?:see listing|unknown|company|linkedin|glassdoor|indeed|isomer|tracker|ecg|moe)$/i.test(
      compact
    )
  ) {
    return true
  }
  // School URL labels like christchurchsec / temasekjc
  if (/(?:sec|jc|poly|edu)$/i.test(compact) && !/\s/.test(name) && compact.length <= 28) {
    return true
  }
  // Host-style lowercase slug with no brand capitals
  if (/^[a-z0-9-]{2,18}$/.test(name)) return true
  return false
}

export const OUTREACH_TIME_BUDGET_MS = 28_000
export const OUTREACH_AI_TIMEOUT_MS = 12_000
export const OUTREACH_SEARCH_TIMEOUT_MS = 8_000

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
    // Org inboxes on edu/moe are ok; person-looking local parts are not.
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

export function isExcludedOutreachSource(url: string, title: string, content: string): boolean {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return true
  }
  if (AGGREGATOR_HOST.test(host) || SCHOOL_HOST.test(host)) return true
  if (/isomer|user[-_ ]?content|tracker\.sg|ecg\./i.test(host)) return true
  const hay = `${title}\n${content}`
  if (SCHOOL_OR_LETTER.test(hay) && !/\b(?:company|pte\.?\s*ltd|corporation|technologies|bank|hospital|studio)\b/i.test(hay)) {
    return true
  }
  if (isStaleOutreachEvidence(hay)) return true
  return false
}

export function resolveOutreachCompanyName(input: {
  title?: string
  url?: string
  content?: string
  claimed?: string | null
}): string {
  const claimed = String(input.claimed || '').replace(/\s+/g, ' ').trim()
  if (claimed && claimed.length >= 2 && !looksLikeUrlSlug(claimed) && !SCHOOL_OR_LETTER.test(claimed)) {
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
    if (!name || looksLikeUrlSlug(name) || SCHOOL_OR_LETTER.test(name)) continue
    if (/^(?:the|our|this|singapore|secondary)$/i.test(name)) continue
    return name
  }

  try {
    const host = new URL(input.url || '').hostname.replace(/^www\./, '')
    const parts = host.split('.').filter(Boolean)
    // Prefer brand.tld (dbs.com.sg → Dbs is weak; use second-level carefully)
    const brand =
      parts.length >= 3 && /^(sg|uk|au|com|co|org|net|gov)$/i.test(parts[parts.length - 1])
        ? parts[parts.length - 2]
        : parts[0]
    if (!brand || AGGREGATOR_HOST.test(host) || SCHOOL_HOST.test(host)) return ''
    if (/^(edu|gov|sch|moe|ecg|www|isomer|tracker)$/i.test(brand)) return ''
    if (looksLikeUrlSlug(brand)) return ''
    return brand.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  } catch {
    return ''
  }
}

export function extractPublicContact(text: string, pageUrl?: string): OutreachCompany['contact'] | null {
  const emails = [...text.matchAll(PUBLIC_EMAIL)].map((m) => m[1].toLowerCase())
  const publicEmail = emails.find(
    (email) => !PERSONAL_EMAIL.test(email) && !isSchoolOrTeacherEmail(email) && !isFabricatedOrPersonalEmail(email)
  )
  if (publicEmail) return { kind: 'email', value: publicEmail }

  const page = text.match(CONTACT_PAGE)?.[0] || pageUrl
  if (page && /^https?:\/\//i.test(page)) {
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

function filterSources(
  gathered: Array<{ title: string; url: string; content: string }>
): Array<{ title: string; url: string; content: string }> {
  const unique = new Map<string, (typeof gathered)[0]>()
  for (const item of gathered) {
    if (isExcludedOutreachSource(item.url, item.title, item.content)) continue
    try {
      const host = new URL(item.url).hostname.replace(/^www\./, '')
      if (!unique.has(host)) unique.set(host, item)
    } catch {
      // skip
    }
  }
  return [...unique.values()].slice(0, 12)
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

  const queries = [
    `${location} company "high school" OR "secondary school" OR JC (internship OR "work attachment" OR "job shadowing") ${field}`,
    `${location} "${field}" (Pte OR Ltd OR Technologies OR Bank OR Hospital) ("work attachment" OR "job shadowing" OR "student internship")`,
    `${field} ${location} "hosts secondary" OR "high school interns" OR "school holiday attachment" company -MOE -ECG -newsletter`,
  ]

  const remaining = () => Math.max(500, deadline - Date.now())
  if (options.signal?.aborted) return []

  const settled = await Promise.all(
    queries.map((query) => searchWeb(query, 5, options.signal))
  )
  const gathered = settled.flat().filter((result) => result.url && /^https?:\/\//i.test(result.url))
  const sources = filterSources(
    gathered.map((result) => ({
      title: result.title || 'Source',
      url: result.url,
      content: result.content || '',
    }))
  )

  if (sources.length === 0) return []

  const heuristic = heuristicOutreachFromSources(sources, interests)
  options.onPartial?.(heuristic)

  if (Date.now() > deadline - 1_500 || options.signal?.aborted) {
    return heuristic
  }

  const prompt = `You help a ${options.age}-year-old secondary/JC/IB student find REPUTABLE COMPANIES or organisations to cold-email for short work attachments, job shadowing, or high-school internships.

STUDENT INTERESTS: ${interests}
FIELD: ${field}
LOCATION: ${location}
${holiday}

WEB EVIDENCE (only use these; do not invent companies or emails):
${sources
  .map((s, i) => `[${i + 1}] ${s.title}\nURL: ${s.url}\n${s.content.slice(0, 500)}`)
  .join('\n\n')}

Return ONLY JSON:
{
  "companies": [
    {
      "company": "Legal or brand company name — never a URL slug, school nickname, or page title fragment",
      "companyDomain": "example.com or null",
      "whyFits": "One sentence tying the company to the student's interests",
      "evidenceTitle": "Short label for the evidence page",
      "evidenceUrl": "https://... must be one of the URLs above",
      "evidenceSnippet": "One short line from that source about hosting school students",
      "contactKind": "email" | "page",
      "contactValue": "public careers/hr/hello email OR a public contact/careers URL — never invent; never a teacher's personal email"
    }
  ]
}

Rules:
- Max 6 companies.
- Only real companies/orgs with evidence of hosting high-school / JC work attachments or shadowing.
- Skip schools, MOE/ECG letters, teacher emails, newsletters, aggregators, and sources older than ~2 years.
- Never invent emails. Prefer careers@ / hr@ / hello@ style inboxes.`

  let parsed: {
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
  try {
    const ai = await withTimeout(
      generateWithFallback({ prompt, maxTokens: 2200, temperature: 0.3 }),
      Math.min(OUTREACH_AI_TIMEOUT_MS, remaining()),
      'outreach-ai'
    )
    parsed = JSON.parse(cleanJson(ai.text))
  } catch {
    return heuristic
  }

  const allowedUrls = new Set(sources.map((s) => s.url))
  const out: OutreachCompany[] = []
  for (const raw of parsed.companies || []) {
    const evidenceUrl = String(raw.evidenceUrl || '').trim()
    if (!evidenceUrl || !allowedUrls.has(evidenceUrl)) continue
    const source = sources.find((s) => s.url === evidenceUrl)!
    if (isExcludedOutreachSource(evidenceUrl, source.title, source.content)) continue

    const company = resolveOutreachCompanyName({
      claimed: raw.company,
      title: source.title,
      url: evidenceUrl,
      content: `${source.content}\n${raw.evidenceSnippet || ''}`,
    })
    if (!company) continue

    let contact: OutreachCompany['contact'] | null = null
    const claimed = String(raw.contactValue || '').trim()
    const kind = raw.contactKind === 'email' ? 'email' : 'page'
    if (kind === 'email' && claimed.includes('@') && !isFabricatedOrPersonalEmail(claimed)) {
      if (source.content.toLowerCase().includes(claimed.toLowerCase())) {
        contact = { kind: 'email', value: claimed.toLowerCase() }
      }
    }
    if (!contact && kind === 'page' && /^https?:\/\//i.test(claimed) && allowedUrls.has(claimed)) {
      contact = { kind: 'page', value: claimed }
    }
    if (!contact) {
      contact = extractPublicContact(source.content, evidenceUrl) || {
        kind: 'page',
        value: evidenceUrl,
      }
    }
    if (contact.kind === 'email' && isFabricatedOrPersonalEmail(contact.value)) {
      contact = { kind: 'page', value: evidenceUrl }
    }

    const domain =
      (raw.companyDomain && String(raw.companyDomain).replace(/^www\./, '')) ||
      companyDomain({ company, companyDomain: raw.companyDomain, url: evidenceUrl }) ||
      undefined

    out.push({
      company,
      companyDomain: domain || undefined,
      whyFits: String(raw.whyFits || `Fits your interest in ${interests}.`).slice(0, 280),
      evidence: {
        title: String(raw.evidenceTitle || source.title).slice(0, 120),
        url: evidenceUrl,
        snippet: String(raw.evidenceSnippet || source.content).replace(/\s+/g, ' ').slice(0, 220),
      },
      contact,
      interests,
    })
    if (out.length >= 6) break
  }

  const final = out.length > 0 ? out : heuristic
  options.onPartial?.(final)
  return final
}

function heuristicOutreachFromSources(
  sources: Array<{ title: string; url: string; content: string }>,
  interests: string
): OutreachCompany[] {
  const out: OutreachCompany[] = []
  for (const source of sources) {
    if (isExcludedOutreachSource(source.url, source.title, source.content)) continue
    const company = resolveOutreachCompanyName({
      title: source.title,
      url: source.url,
      content: source.content,
    })
    if (!company) continue
    const contact =
      extractPublicContact(source.content, source.url) || ({ kind: 'page', value: source.url } as const)
    if (contact.kind === 'email' && isFabricatedOrPersonalEmail(contact.value)) continue
    let host = ''
    try {
      host = new URL(source.url).hostname.replace(/^www\./, '')
    } catch {
      host = ''
    }
    out.push({
      company,
      companyDomain: host.includes('.') ? host : undefined,
      whyFits: `Appears in company work-attachment or high-school internship coverage related to ${interests}.`,
      evidence: {
        title: source.title.slice(0, 120),
        url: source.url,
        snippet: source.content.replace(/\s+/g, ' ').slice(0, 220),
      },
      contact,
      interests,
    })
    if (out.length >= 4) break
  }
  return out
}

export function outreachInitial(company: string): string {
  return companyInitial(company)
}
