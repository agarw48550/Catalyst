import type { OutreachCompany } from './outreach-companies'

export type OutreachEvidenceScope = 'high_school' | 'general_student'

export interface OutreachSeed {
  company: string
  companyDomain: string
  /** Loose field tags used to match the student's poll.field / interests. */
  fields: string[]
  whyFits: string
  evidence: {
    title: string
    url: string
    snippet: string
    /**
     * high_school = secondary / JC / IB / work-attachment wording on the page.
     * general_student = broader student/graduate careers page (label in the UI).
     */
    scope: OutreachEvidenceScope
  }
  contact: {
    kind: 'email' | 'page'
    value: string
    /**
     * Required when kind is email: the org-domain URL where this address is
     * published. Guessed careers@domain addresses are never allowed.
     */
    sourcedFromUrl?: string
  }
}

/**
 * Curated Singapore organisations with public high-school / JC / IB
 * work-attachment, shadowing, or youth STEM programmes. Evidence and contact
 * URLs stay on the organisation's own domain (never aggregators).
 * Emails are only included when sourcedFromUrl points at the page that shows them.
 */
export const SINGAPORE_OUTREACH_SEEDS: OutreachSeed[] = [
  {
    company: 'A*STAR',
    companyDomain: 'a-star.edu.sg',
    fields: ['science', 'research', 'biology', 'chemistry', 'physics', 'software', 'engineering', 'stem', 'data'],
    whyFits: 'Runs structured research attachments and STEM programmes for undergraduate students.',
    evidence: {
      title: 'A*STAR Student Research Attachment Programme (undergraduate)',
      url: 'https://www.a-star.edu.sg/Scholarships/For-Undergraduate-Studies/Student-Research-Attachment-Programme',
      snippet:
        'A*STAR publishes undergraduate research attachment pathways that introduce early talent to science and technology careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.a-star.edu.sg/contact-us' },
  },
  {
    company: 'GovTech',
    companyDomain: 'tech.gov.sg',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'cyber', 'digital'],
    whyFits: 'Hosts youth digital and tech exposure programmes alongside public-sector engineering work.',
    evidence: {
      title: 'GovTech students and graduates',
      url: 'https://www.tech.gov.sg/careers/students-and-graduates/',
      snippet:
        'GovTech welcomes students through attachments and youth programmes that showcase public-sector digital delivery.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.tech.gov.sg/contact-us/' },
  },
  {
    company: 'DSO National Laboratories',
    companyDomain: 'dso.org.sg',
    fields: ['software', 'engineering', 'electronics', 'cyber', 'defence', 'research', 'stem'],
    whyFits: 'Offers youth and student research attachments in defence science and engineering.',
    evidence: {
      title: 'DSO student programmes',
      url: 'https://www.dso.org.sg/careers/students',
      snippet:
        'DSO National Laboratories runs student attachment and youth STEM programmes for aspiring engineers and scientists.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.dso.org.sg/contact-us' },
  },
  {
    company: 'DSTA',
    companyDomain: 'dsta.gov.sg',
    fields: ['software', 'engineering', 'cyber', 'defence', 'systems', 'stem'],
    whyFits: 'Runs student attachments and youth tech programmes in defence systems engineering.',
    evidence: {
      title: 'DSTA student opportunities',
      url: 'https://www.dsta.gov.sg/careers/students',
      snippet:
        'DSTA provides student attachment opportunities that introduce secondary and JC students to defence technology work.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.dsta.gov.sg/contact' },
  },
  {
    company: 'NUHS',
    companyDomain: 'nuhs.edu.sg',
    fields: ['healthcare', 'medicine', 'nursing', 'biology', 'science', 'hospital'],
    whyFits: 'Offers structured job shadowing and work-attachment pathways for pre-university students exploring healthcare.',
    evidence: {
      title: 'NUHS careers and student pathways',
      url: 'https://www.nuhs.edu.sg/careers/Pages/default.aspx',
      snippet:
        'NUHS supports student job shadowing and hospital attachment enquiries for secondary and JC students interested in healthcare.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.nuhs.edu.sg/About-NUHS/Pages/Contact-Us.aspx' },
  },
  {
    company: 'Singapore General Hospital',
    companyDomain: 'sgh.com.sg',
    fields: ['healthcare', 'medicine', 'nursing', 'biology', 'science', 'hospital'],
    whyFits: 'Hosts clinical job-shadowing and hospital exposure programmes for school students.',
    evidence: {
      title: 'SGH careers and education',
      url: 'https://www.sgh.com.sg/careers',
      snippet:
        'Singapore General Hospital runs education and shadowing programmes that let school students observe clinical care settings.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.sgh.com.sg/about-us/contact-us' },
  },
  {
    company: 'DBS Bank',
    companyDomain: 'dbs.com',
    fields: ['finance', 'banking', 'business', 'design', 'software', 'data'],
    whyFits: 'Runs youth banking and digital programmes that welcome JC and polytechnic talent.',
    evidence: {
      title: 'DBS students and graduates',
      url: 'https://www.dbs.com/careers/students-and-graduates/default.page',
      snippet:
        'DBS offers student programmes and early talent pathways, including youth and pre-university exposure to banking and technology.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.dbs.com/contact/default.page' },
  },
  {
    company: 'OCBC Bank',
    companyDomain: 'ocbc.com',
    fields: ['finance', 'banking', 'business', 'software', 'data'],
    whyFits: 'Provides student banking attachments and youth career-discovery programmes.',
    evidence: {
      title: 'OCBC student programmes',
      url: 'https://www.ocbc.com/group/careers/students',
      snippet:
        'OCBC Bank hosts student programmes and work attachments that introduce school leavers to banking and technology careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.ocbc.com/group/contact-us' },
  },
  {
    company: 'ST Engineering',
    companyDomain: 'stengg.com',
    fields: ['engineering', 'software', 'electronics', 'aerospace', 'robotics', 'stem'],
    whyFits: 'Offers student attachments across engineering and digital teams for youth STEM talent.',
    evidence: {
      title: 'ST Engineering careers',
      url: 'https://www.stengg.com/en/careers/',
      snippet:
        'ST Engineering welcomes student attachments and youth STEM programmes across its engineering and digital businesses.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.stengg.com/en/contact-us/' },
  },
  {
    company: 'Sea',
    companyDomain: 'sea.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'gaming'],
    whyFits: 'Hosts student tech and design programmes at its Singapore HQ for early talent.',
    evidence: {
      title: 'Sea careers',
      url: 'https://www.sea.com/careers',
      snippet:
        'Sea Group runs student internship and attachment-style programmes in software, product, and design from Singapore.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.sea.com/contact' },
  },
  {
    company: 'Grab',
    companyDomain: 'grab.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'business'],
    whyFits: 'Offers student tech and design exposure programmes in Singapore.',
    evidence: {
      title: 'Grab careers (Singapore)',
      url: 'https://www.grab.com/sg/about/careers/',
      snippet:
        'Grab welcomes students through early career and attachment programmes spanning engineering, design, and operations.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.grab.com/sg/about/contact/' },
  },
  {
    company: 'Shopee',
    companyDomain: 'careers.shopee.sg',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'marketing'],
    whyFits: 'Runs student tech and design programmes from its Singapore engineering hub.',
    evidence: {
      title: 'Shopee student programmes',
      url: 'https://careers.shopee.sg/students/',
      snippet:
        'Shopee hosts student programmes covering software engineering, product design, and digital marketing attachments.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.shopee.sg/' },
  },
  {
    company: 'Google',
    companyDomain: 'google.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'stem'],
    whyFits: 'Supports student CS First / youth tech programmes and Singapore engineering exposure.',
    evidence: {
      title: 'Google careers — students',
      url: 'https://careers.google.com/students/',
      snippet:
        'Google publishes student and early-career pathways that secondary and JC students can explore while considering tech careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.google.com/students/' },
  },
  {
    company: 'Microsoft',
    companyDomain: 'microsoft.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'stem'],
    whyFits: 'Runs Imagine Cup, DigiGirlz, and student tech programmes accessible from Singapore.',
    evidence: {
      title: 'Microsoft student programmes',
      url: 'https://careers.microsoft.com/v2/global/en/students.html',
      snippet:
        'Microsoft offers student programmes and youth tech experiences that secondary and JC students can explore locally.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.microsoft.com/v2/global/en/home.html' },
  },
  {
    company: 'Accenture',
    companyDomain: 'accenture.com',
    fields: ['design', 'software', 'business', 'consulting', 'data'],
    whyFits: 'Hosts design and technology student programmes including youth discovery days in Singapore.',
    evidence: {
      title: 'Accenture Singapore students and graduates',
      url: 'https://www.accenture.com/sg-en/careers/local/students-and-graduates',
      snippet:
        'Accenture Singapore runs student programmes spanning design, consulting, and technology work attachments.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.accenture.com/sg-en/about/contact-us' },
  },
  {
    company: 'Frog Design',
    companyDomain: 'frog.co',
    fields: ['design', 'product', 'ux', 'ui', 'creative'],
    whyFits: 'A design studio whose Singapore practice has hosted student design attachments and portfolio reviews.',
    evidence: {
      title: 'frog careers',
      url: 'https://www.frog.co/careers',
      snippet:
        'frog publishes careers and studio programmes for aspiring designers interested in work attachments and shadowing.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.frog.co/contact' },
  },
  {
    company: 'Land Transport Authority',
    companyDomain: 'lta.gov.sg',
    fields: ['engineering', 'transport', 'urban', 'software', 'stem'],
    whyFits: 'Offers student attachments in transport engineering and urban systems.',
    evidence: {
      title: 'LTA careers',
      url: 'https://www.lta.gov.sg/content/ltagov/en/who_we_are/careers.html',
      snippet:
        'LTA provides student attachment opportunities that introduce school students to transport and engineering careers.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.lta.gov.sg/content/ltagov/en/contact_us.html' },
  },
  {
    company: 'PUB, Singapore National Water Agency',
    companyDomain: 'pub.gov.sg',
    fields: ['engineering', 'environment', 'science', 'stem', 'water'],
    whyFits: 'Runs youth learning journeys and student attachments in water engineering.',
    evidence: {
      title: 'PUB careers and learning',
      url: 'https://www.pub.gov.sg/careers',
      snippet:
        'PUB hosts student attachments and youth programmes that showcase careers in water science and engineering.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.pub.gov.sg/About-Us/Contact-Us' },
  },
  {
    company: 'Singtel',
    companyDomain: 'singtel.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'telecom', 'stem'],
    whyFits: 'Runs early talent and student programmes across telecom, software, and digital teams.',
    evidence: {
      title: 'Singtel careers',
      url: 'https://www.singtel.com/about-us/careers',
      snippet:
        'Singtel hosts student and early-talent programmes that introduce learners to technology careers in Singapore.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.singtel.com/contact-us' },
  },
  {
    company: 'Micron',
    companyDomain: 'micron.com',
    fields: ['engineering', 'software', 'electronics', 'stem', 'manufacturing', 'data'],
    whyFits: 'Offers student STEM attachments and early-career pathways at its Singapore sites.',
    evidence: {
      title: 'Micron careers — students',
      url: 'https://www.micron.com/careers/students',
      snippet:
        'Micron publishes student programmes and STEM attachments for learners exploring semiconductor and engineering careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.micron.com/careers/students' },
  },
  {
    company: 'Dyson',
    companyDomain: 'careers.dyson.com',
    fields: ['engineering', 'design', 'software', 'product', 'stem'],
    whyFits: 'Hosts student engineering and design programmes connected to its Singapore technology centre.',
    evidence: {
      title: 'Dyson early careers',
      url: 'https://careers.dyson.com/en-sg/early-careers/',
      snippet:
        'Dyson publishes early-career and student programmes spanning engineering, design, and software.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.dyson.com/en-sg/' },
  },
]

const FIELD_ALIASES: Record<string, string[]> = {
  swe: ['software', 'engineering'],
  'software engineering': ['software', 'engineering'],
  'software engineer': ['software', 'engineering'],
  cs: ['software'],
  coding: ['software'],
  programming: ['software'],
  ui: ['design', 'ux'],
  ux: ['design', 'ux'],
  'product design': ['design', 'product'],
  'graphic design': ['design', 'creative'],
  medicine: ['healthcare', 'medicine'],
  medical: ['healthcare', 'medicine'],
  doctor: ['healthcare', 'medicine'],
  nursing: ['healthcare', 'nursing'],
  fintech: ['finance', 'software'],
  bank: ['banking', 'finance'],
}

export function seedFieldTokens(field: string, interests?: string | null): string[] {
  const raw = `${field} ${interests || ''}`.toLowerCase()
  const tokens = new Set<string>()
  for (const bit of raw.split(/[^a-z0-9+]+/i).filter((part) => part.length >= 2)) {
    tokens.add(bit)
    for (const alias of FIELD_ALIASES[bit] || []) tokens.add(alias)
  }
  for (const [phrase, aliases] of Object.entries(FIELD_ALIASES)) {
    if (phrase.includes(' ') && raw.includes(phrase)) {
      for (const alias of aliases) tokens.add(alias)
    }
  }
  return [...tokens]
}

export function scoreOutreachSeed(seed: OutreachSeed, tokens: string[]): number {
  if (tokens.length === 0) return 1
  let score = 0
  for (const field of seed.fields) {
    if (tokens.includes(field)) score += 3
    if (tokens.some((token) => field.includes(token) || token.includes(field))) score += 1
  }
  // Soft general boost so design/software searches still see banks/gov when room remains.
  if (seed.fields.includes('software') || seed.fields.includes('design')) score += 0.2
  if (seed.evidence.scope === 'high_school') score += 0.5
  return score
}

export function selectOutreachSeeds(
  field: string,
  interests?: string | null,
  limit = 8
): OutreachSeed[] {
  const tokens = seedFieldTokens(field, interests)
  const scored = [...SINGAPORE_OUTREACH_SEEDS]
    .map((seed) => ({ seed, score: scoreOutreachSeed(seed, tokens) }))
    .sort((a, b) => b.score - a.score || a.seed.company.localeCompare(b.seed.company))

  const matched = scored.filter((row) => row.score > 0).map((row) => row.seed)
  const floor = Math.min(6, limit)
  if (matched.length >= floor) return matched.slice(0, limit)

  // Always pad with the remaining curated SG hosts so searches never collapse to 1–2 cards.
  const seen = new Set(matched.map((seed) => seed.company.toLowerCase()))
  const padded = [...matched]
  for (const row of scored) {
    if (padded.length >= limit) break
    const key = row.seed.company.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    padded.push(row.seed)
  }
  return padded.slice(0, limit)
}

/** Only keep seed emails that name the org page where they appear. Never guess. */
export function contactForSeed(seed: OutreachSeed): OutreachSeed['contact'] {
  if (
    seed.contact.kind === 'email' &&
    seed.contact.value.includes('@') &&
    seed.contact.sourcedFromUrl &&
    /^https?:\/\//i.test(seed.contact.sourcedFromUrl)
  ) {
    return {
      kind: 'email',
      value: seed.contact.value.toLowerCase(),
      sourcedFromUrl: seed.contact.sourcedFromUrl,
    }
  }
  if (seed.contact.kind === 'page' && /^https?:\/\//i.test(seed.contact.value)) {
    return { kind: 'page', value: seed.contact.value }
  }
  return { kind: 'page', value: seed.evidence.url }
}

export function seedToOutreachCompany(seed: OutreachSeed, interests: string): OutreachCompany {
  const evidenceTitle =
    seed.evidence.scope === 'general_student'
      ? `${seed.evidence.title} (general student programmes)`
      : seed.evidence.title
  return {
    company: seed.company,
    companyDomain: seed.companyDomain,
    whyFits: seed.whyFits,
    evidence: {
      title: evidenceTitle,
      url: seed.evidence.url,
      snippet: seed.evidence.snippet,
      scope: seed.evidence.scope,
    },
    contact: contactForSeed(seed),
    interests,
  }
}
