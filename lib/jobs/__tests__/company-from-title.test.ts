import { describe, expect, it } from 'vitest'
import {
  companyFromTitle,
  listingDisplayTitle,
  normalizeKnownEmployer,
  resolveCompanyName,
  stripRoleFromCompany,
} from '../company-from-title'

describe('company from title', () => {
  it('extracts employer suffixes from common title patterns', () => {
    expect(companyFromTitle('Software Engineering Intern at Blocktech')).toBe('Blocktech')
    expect(companyFromTitle('Data Analyst Internship | Paperfold')).toBe('Paperfold')
  })

  it('prefers extracted hiringOrganization over See listing', () => {
    expect(
      resolveCompanyName({
        company: 'See listing',
        title: 'Design Intern at Acme',
        extracted: 'Acme Labs',
      })
    ).toBe('Acme Labs')
    expect(resolveCompanyName({ company: 'See listing', title: 'Design Intern at Acme' })).toBe('Acme')
  })

  it('uses the hiring organisation, never a team name or job board', () => {
    expect(
      companyFromTitle('Centre for Strategic Infocomm Technologies (IT Applications)')
    ).toBe('Centre for Strategic Infocomm Technologies')
    expect(
      resolveCompanyName({
        company: 'IT Applications',
        title: 'Centre for Strategic Infocomm Technologies (IT Applications)',
      })
    ).toBe('Centre for Strategic Infocomm Technologies')
    expect(
      resolveCompanyName({
        company: 'Linked In Jobs',
        title: 'Marketing Intern at NCS | LinkedIn',
      })
    ).toBe('NCS')
    expect(resolveCompanyName({ company: 'Glassdoor', title: 'NCS Marketing Intern | Glassdoor' })).toBe('')
    expect(
      resolveCompanyName({
        company: 'Linked In Jobs',
        title: 'Infineon Technologies hiring Software Engineering Intern in Singapore',
      })
    ).toBe('Infineon Technologies')
  })

  it('strips board suffixes and repairs merged employer names', () => {
    expect(listingDisplayTitle('Software Engineering Intern | Linked In Jobs')).toBe(
      'Software Engineering Intern'
    )
    expect(listingDisplayTitle('Marketing Intern - Glassdoor')).toBe('Marketing Intern')
    expect(stripRoleFromCompany('Information Dso National Laboratories')).toBe(
      'DSO National Laboratories'
    )
    expect(normalizeKnownEmployer('Microagility Services')).toBe('Micro Agility Services')
  })

  it('strips Greenhouse Job Application chrome and repeated locations', () => {
    expect(
      listingDisplayTitle(
        'Job Application for Intern Software Developer – Singapore – 2027 at Squarepoint Capital'
      )
    ).toBe('Intern Software Developer – Singapore')
    expect(listingDisplayTitle('Product Designer — Singapore, Singapore')).toBe(
      'Product Designer'
    )
  })

  it('strips Glassdoor hiring chrome and trailing employer/location tails', () => {
    expect(
      listingDisplayTitle(
        'Doctor Anywhere hiring [SG] Intern, Software Engineer Job in Singapore'
      )
    ).toBe('Intern, Software Engineer')
    expect(
      listingDisplayTitle(
        'Internship - AI Software Engineering at Infineon Technologies — Singapore'
      )
    ).toBe('Internship - AI Software Engineering')
  })

  it('rejects redacted phone strings and location/date employer fragments', () => {
    expect(
      resolveCompanyName({
        company: '[phone hidden]',
        title: 'Software Engineer Intern at Garena',
      })
    ).toBe('Garena')
    expect(
      resolveCompanyName({
        company: 'Singapore - 2027 at Squarepoint Capital · Singapore',
        title: 'Intern Software Developer – Singapore – 2027 at Squarepoint Capital',
      })
    ).toBe('Squarepoint Capital')
  })

  it('parses Block Tech hiring chrome and rejects season/product slug employers', () => {
    expect(
      companyFromTitle(
        "Block Tech (Netherlands) hiring Software Engineer | Internship | Summer '27"
      )
    ).toBe('Block Tech')
    expect(
      listingDisplayTitle(
        "Block Tech (Netherlands) hiring Software Engineer | Internship | Summer '27"
      )
    ).toBe('Software Engineer')
    expect(listingDisplayTitle('Software Engineer in Singapore, Singapore')).toBe(
      'Software Engineer – Singapore'
    )
    expect(
      resolveCompanyName({
        company: 'Summer 27 Blocktech Netherlands',
        title: "Block Tech (Netherlands) hiring Software Engineer | Internship | Summer '27",
      })
    ).toBe('Block Tech')
    expect(
      resolveCompanyName({
        company: 'Google Cloud Storage Google',
        title: 'Software Engineering Intern',
      })
    ).toBe('Google')
  })
})
