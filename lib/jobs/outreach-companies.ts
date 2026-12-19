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

async function searchWeb(query: string, max = 5) {
  try {
    return await searchTavily(query, max)
  } catch {
    try {
      return await searchDuckDuckGo(query, max)
    } catch {
      return []
    }
  }
}

export function extractPublicContact(text: string, pageUrl?: string): OutreachCompany['contact'] | null {
  const emails = [...text.matchAll(PUBLIC_EMAIL)].map((m) => m[1].toLowerCase())
  const publicEmail = emails.find((email) => !PERSONAL_EMAIL.test(email))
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
  // Reject obviously invented placeholders
  return /^(hr|careers|jobs)@example\./i.test(email) || /@email\.com$/i.test(email)
}

function singaporeHolidayHint(location: string): string {
  if (/\bsingapore\b|\bsg\b/i.test(location)) {
    return 'Prefer June or Nov–Dec school-holiday / work-attachment timing when mentioned.'
  }
  return 'Prefer short school-holiday or work-shadowing programmes when mentioned.'
}

export async function findOutreachCompanies(
  poll: JobPoll,
  options: { age: number; interests?: string | null } = { age: 16 }
): Promise<OutreachCompany[]> {
  const field = poll.field.trim()
  const location = (poll.location || '').trim() || 'Singapore'
  const interests = (options.interests || poll.skills || field).trim()
  const holiday = singaporeHolidayHint(location)

  const queries = [
    `${location} ${field} high school internship OR "work attachment" OR "job shadowing" OR "MOE ECG"`,
    `${location} "${field}" "secondary school" OR JC OR IB internship OR "work shadowing"`,
    `${field} ${location} company hosted high school interns OR school partnership internship`,
  ]

  const gathered: Array<{ title: string; url: string; content: string }> = []
  for (const query of queries) {
    const results = await searchWeb(query, 5)
    for (const result of results) {
      if (!result.url || !/^https?:\/\//i.test(result.url)) continue
      gathered.push({
        title: result.title || 'Source',
        url: result.url,
        content: result.content || '',
      })
    }
  }

  const unique = new Map<string, (typeof gathered)[0]>()
  for (const item of gathered) {
    try {
      const host = new URL(item.url).hostname.replace(/^www\./, '')
      if (!unique.has(host)) unique.set(host, item)
    } catch {
      // skip bad urls
    }
  }
  const sources = [...unique.values()].slice(0, 12)

  if (sources.length === 0) return []

  const prompt = `You help a ${options.age}-year-old secondary/JC/IB student find REPUTABLE companies to cold-email for short work attachments, job shadowing, or high-school internships (not university-only roles).

STUDENT INTERESTS: ${interests}
FIELD: ${field}
LOCATION: ${location}
${holiday}

WEB EVIDENCE (only use these; do not invent companies or emails):
${sources
  .map(
    (s, i) =>
      `[${i + 1}] ${s.title}\nURL: ${s.url}\n${s.content.slice(0, 500)}`
  )
  .join('\n\n')}

Return ONLY JSON:
{
  "companies": [
    {
      "company": "Legal or brand name",
      "companyDomain": "example.com or null",
      "whyFits": "One sentence tying the company to the student's interests",
      "evidenceTitle": "Short label for the evidence page",
      "evidenceUrl": "https://... must be one of the URLs above",
      "evidenceSnippet": "One short quote-like line from that source about hosting school students",
      "contactKind": "email" | "page",
      "contactValue": "public careers/hr/hello email OR a public contact/careers URL from the evidence — never invent; never use personal gmail/yahoo addresses"
    }
  ]
}

Rules:
- Max 6 companies.
- Skip results that are only job boards, blogs without a named employer, or university-only programmes.
- If no public contact appears in the evidence, use contactKind "page" with the evidence URL itself.
- Never fabricate an email address.`

  const ai = await generateWithFallback({ prompt, maxTokens: 3000, temperature: 0.3 })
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
    parsed = JSON.parse(cleanJson(ai.text))
  } catch {
    return heuristicOutreachFromSources(sources, interests)
  }

  const allowedUrls = new Set(sources.map((s) => s.url))
  const out: OutreachCompany[] = []
  for (const raw of parsed.companies || []) {
    const company = String(raw.company || '').trim()
    const evidenceUrl = String(raw.evidenceUrl || '').trim()
    if (!company || !evidenceUrl || !allowedUrls.has(evidenceUrl)) continue
    const source = sources.find((s) => s.url === evidenceUrl)!
    let contact: OutreachCompany['contact'] | null = null
    const claimed = String(raw.contactValue || '').trim()
    const kind = raw.contactKind === 'email' ? 'email' : 'page'
    if (kind === 'email' && claimed.includes('@') && !isFabricatedOrPersonalEmail(claimed)) {
      // Only keep emails that also appear in the source text (anti-fabrication).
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

  return out.length > 0 ? out : heuristicOutreachFromSources(sources, interests)
}

function heuristicOutreachFromSources(
  sources: Array<{ title: string; url: string; content: string }>,
  interests: string
): OutreachCompany[] {
  const out: OutreachCompany[] = []
  for (const source of sources) {
    const host = (() => {
      try {
        return new URL(source.url).hostname.replace(/^www\./, '')
      } catch {
        return ''
      }
    })()
    if (!host || /linkedin\.|internsg\.|glassdoor\.|indeed\.|reddit\./i.test(host)) continue
    const company = host.split('.')[0]?.replace(/[-_]/g, ' ') || host
    const contact =
      extractPublicContact(source.content, source.url) || ({ kind: 'page', value: source.url } as const)
    if (contact.kind === 'email' && isFabricatedOrPersonalEmail(contact.value)) continue
    out.push({
      company: company.replace(/\b\w/g, (c) => c.toUpperCase()),
      companyDomain: host.includes('.') ? host : undefined,
      whyFits: `Appears in school-internship or work-attachment coverage related to ${interests}.`,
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
