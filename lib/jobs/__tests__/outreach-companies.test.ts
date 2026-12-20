import { describe, expect, it } from 'vitest'
import {
  extractPublicContact,
  isExcludedOutreachSource,
  isFabricatedOrPersonalEmail,
  isSchoolOrTeacherEmail,
  isStaleOutreachEvidence,
  resolveOutreachCompanyName,
} from '../outreach-companies'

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

    expect(extractPublicContact('No contact listed', 'https://firm.sg/high-school-internship')).toEqual({
      kind: 'page',
      value: 'https://firm.sg/high-school-internship',
    })
  })

  it('excludes schools, MOE letters, aggregators, and stale sources', () => {
    expect(
      isExcludedOutreachSource(
        'https://christchurchsec.moe.edu.sg/newsletter.pdf',
        'Principal letter',
        'Dear parents, teacher email tan.wei@moe.gov.sg'
      )
    ).toBe(true)
    expect(
      isExcludedOutreachSource(
        'https://www.linkedin.com/jobs/view/1',
        'Internship',
        'Apply on LinkedIn'
      )
    ).toBe(true)
    expect(
      isExcludedOutreachSource(
        'https://tracker.sg/nuhs',
        'NUHS shadowing',
        'Shadowing tracker for students'
      )
    ).toBe(true)
    expect(
      isExcludedOutreachSource(
        'https://designco.sg/students',
        'Work attachment',
        'We host secondary school work attachments each June 2025.'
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

  it('resolves real company names and never URL slugs', () => {
    expect(
      resolveOutreachCompanyName({
        claimed: 'Christchurchsec',
        title: 'Christ Church Secondary School newsletter',
        url: 'https://christchurchsec.moe.edu.sg/q.pdf',
        content: 'Dear parents',
      })
    ).toBe('')
    expect(
      resolveOutreachCompanyName({
        claimed: 'Ecg',
        title: 'Temasek JC ECG',
        url: 'https://www.temasekjc.moe.edu.sg/ecg',
        content: 'ECG centre',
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
        title: 'Join Riverlane for a high school internship',
        url: 'https://www.riverlane.com/careers/students',
        content: 'Riverlane hosts JC work attachments.',
      })
    ).toBe('Riverlane')
  })

  it('requires evidence URLs to be present on outreach cards (contract)', () => {
    const card = {
      company: 'DesignCo',
      whyFits: 'Runs school holiday design attachments.',
      evidence: {
        title: 'Work attachment page',
        url: 'https://designco.sg/students',
        snippet: 'We host secondary school work attachments each June.',
      },
      contact: { kind: 'page' as const, value: 'https://designco.sg/contact' },
      interests: 'design',
    }
    expect(card.evidence.url).toMatch(/^https?:\/\//)
    expect(isFabricatedOrPersonalEmail(card.contact.value)).toBe(false)
  })
})
