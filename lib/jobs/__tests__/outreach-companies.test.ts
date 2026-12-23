import { describe, expect, it } from 'vitest'
import {
  ensureOutreachVolume,
  extractPublicContact,
  hasYouthHostingEvidence,
  isExcludedOutreachSource,
  isFabricatedOrPersonalEmail,
  isSchoolOrTeacherEmail,
  isStaleOutreachEvidence,
  isUniversityOnlyAd,
  normalizeEvidenceSnippet,
  resolveOutreachCompanyName,
} from '../outreach-companies'
import { selectOutreachSeeds, seedToOutreachCompany } from '../outreach-seeds'

describe('outreach contact safety', () => {
  it('keeps public careers emails and rejects personal inboxes', () => {
    expect(isFabricatedOrPersonalEmail('careers@acme.com')).toBe(false)
    expect(isFabricatedOrPersonalEmail('hr@example.com')).toBe(true)
    expect(isFabricatedOrPersonalEmail('jane.doe@gmail.com')).toBe(true)
    expect(isFabricatedOrPersonalEmail('internships@gov.sg')).toBe(false)
  })

  it('rejects teacher and school personal emails while keeping org inboxes', () => {
    expect(isSchoolOrTeacherEmail('tan.wei@moe.gov.sg')).toBe(true)
    expect(isSchoolOrTeacherEmail('jane.doe@christchurchsec.edu.sg')).toBe(true)
    expect(isSchoolOrTeacherEmail('careers@acme.com')).toBe(false)
    expect(isSchoolOrTeacherEmail('hr@dbs.com.sg')).toBe(false)
  })

  it('extracts a public email or contact page — never invents one', () => {
    expect(
      extractPublicContact(
        'Email careers@designco.sg for work attachment enquiries. Also see https://designco.sg/contact'
      )
    ).toEqual({ kind: 'email', value: 'careers@designco.sg' })

    expect(
      extractPublicContact('Write to alex@gmail.com about shadowing', 'https://firm.sg/careers')
    ).toEqual({ kind: 'page', value: 'https://firm.sg/careers' })
  })

  it('rejects aggregators and university-only ads from fixture-like results', () => {
    expect(
      isExcludedOutreachSource(
        'https://internshipglobal.com/national-university-design-internship',
        'National University design internship',
        'Top universities offering summer internships for undergraduates only.'
      )
    ).toBe(true)

    expect(
      isExcludedOutreachSource(
        'https://www.efinancialcareers.com/jobs/blocktech-summer-internship',
        'BlockTech university summer internship',
        'Penultimate year undergraduate software internship. Degree required.'
      )
    ).toBe(true)

    expect(isUniversityOnlyAd('Penultimate year undergraduate internship. Degree required.')).toBe(
      true
    )
    expect(
      hasYouthHostingEvidence(
        'We host secondary school work attachments and JC job shadowing each June.'
      )
    ).toBe(true)

    expect(
      isExcludedOutreachSource(
        'https://www.tech.gov.sg/careers/students-and-graduates/',
        'GovTech students',
        'GovTech welcomes secondary school and JC students for work attachment programmes.'
      )
    ).toBe(false)
  })

  it('flags evidence older than about two years', () => {
    expect(isStaleOutreachEvidence('Programme ran in 2019 and 2020.', new Date('2026-12-20'))).toBe(
      true
    )
    expect(isStaleOutreachEvidence('Open for June 2025 attachments.', new Date('2026-12-20'))).toBe(
      false
    )
  })

  it('resolves real company names and never URL slugs or generic scrapes', () => {
    expect(
      resolveOutreachCompanyName({
        claimed: 'National University',
        title: 'National University design internship',
        url: 'https://internshipglobal.com/x',
        content: 'Aggregator blog of university internships',
      })
    ).toBe('')
    expect(
      resolveOutreachCompanyName({
        claimed: 'DesignCo',
        title: 'DesignCo hosts secondary school attachments',
        url: 'https://designco.sg/students',
        content: 'DesignCo hosts secondary school work attachments each June.',
      })
    ).toBe('DesignCo')
    expect(
      resolveOutreachCompanyName({
        url: 'https://g.co/xyz',
        title: 'Student programmes',
        content: 'We host secondary school work attachments.',
      })
    ).toBe('')
  })

  it('repairs glued evidence snippets such as ourlow latency', () => {
    expect(normalizeEvidenceSnippet('ourlow latency systems for students')).toBe(
      'our low latency systems for students'
    )
  })

  it('seeds 6–10 reputable SG orgs for design and software searches', () => {
    const design = selectOutreachSeeds('design', 'product design', 8, 'Singapore')
    expect(design.length).toBeGreaterThanOrEqual(6)
    expect(design.length).toBeLessThanOrEqual(10)
    expect(design.every((seed) => !/internshipglobal|efinancialcareers|glassdoor|linkedin/i.test(seed.evidence.url))).toBe(
      true
    )
    expect(design.some((seed) => /frog|accenture|govtech|grab|sea/i.test(seed.company))).toBe(true)

    const swe = selectOutreachSeeds('software engineering', null, 8, 'Singapore')
    expect(swe.length).toBeGreaterThanOrEqual(6)
    const cards = swe.map((seed) => seedToOutreachCompany(seed, 'software engineering'))
    expect(cards.every((card) => card.evidence.url.startsWith('https://'))).toBe(true)
    expect(cards.every((card) => card.company.length > 2)).toBe(true)
    expect(cards.some((card) => /A\*STAR|GovTech|DSO|Grab|Google|Microsoft/i.test(card.company))).toBe(
      true
    )
    // Never invent careers@domain addresses — contact pages unless an email was sourced.
    expect(cards.every((card) => card.contact.kind === 'page' || Boolean(card.contact.sourcedFromUrl))).toBe(
      true
    )
    expect(cards.every((card) => !/^careers@/i.test(card.contact.value) || Boolean(card.contact.sourcedFromUrl))).toBe(
      true
    )
    expect(cards.some((card) => /general student programmes/i.test(card.evidence.title))).toBe(true)
  })

  it('seeds India orgs for India locations with contact pages only', () => {
    const india = selectOutreachSeeds('software engineering', null, 8, 'Pune, Maharashtra, India')
    expect(india.length).toBeGreaterThanOrEqual(6)
    expect(india.some((seed) => /TCS|Infosys|Wipro|NASSCOM|ISRO|NSDC/i.test(seed.company))).toBe(true)
    expect(india.every((seed) => seed.contact.kind === 'page')).toBe(true)
    expect(india.every((seed) => seed.contact.value.startsWith('https://'))).toBe(true)
  })

  it('extracts emails only when they appear in sourced page text', () => {
    expect(
      extractPublicContact(
        'Write to careers@designco.sg for attachments.',
        'https://designco.sg/students'
      )
    ).toEqual({
      kind: 'email',
      value: 'careers@designco.sg',
      sourcedFromUrl: 'https://designco.sg/students',
    })
    // No email in the text → contact page, never a guessed careers@domain.
    expect(extractPublicContact('See our programmes.', 'https://grab.com/sg/about/careers/')).toEqual({
      kind: 'page',
      value: 'https://grab.com/sg/about/careers/',
    })
  })

  it('pads sparse live results up to the curated floor and keeps stable seed names', () => {
    const sparse = [
      seedToOutreachCompany(selectOutreachSeeds('SWE', null, 1)[0], 'SWE'),
    ]
    const padded = ensureOutreachVolume(sparse, 'SWE', 'SWE', 8)
    expect(padded.length).toBeGreaterThanOrEqual(6)
    expect(padded.length).toBeLessThanOrEqual(10)
    expect(padded[0]?.company).toBe(sparse[0]?.company)
    const again = ensureOutreachVolume(sparse, 'SWE', 'SWE', 8)
    expect(again.map((card) => card.company)).toEqual(padded.map((card) => card.company))
  })
})
