import { describe, expect, it } from 'vitest'
import {
  companyFromTitle,
  isJobBoardName,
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
    ).toBe('Intern Software Developer')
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
    expect(
      listingDisplayTitle('Online Data Analyst (English Language) at TELUS Digital ...')
    ).toBe('Online Data Analyst (English Language)')
  })

  it('prefers ATS URL slugs over truncated scrape employers', () => {
    expect(
      resolveCompanyName({
        company: 'Energy',
        title: 'Firmware Engineer',
        url: 'https://boards.greenhouse.io/advancedenergy/jobs/123',
      })
    ).toBe('Advanced Energy')
    // Live Round 36: scrape truncated to "Energy" with Advanced Energy careers host.
    expect(
      resolveCompanyName({
        company: 'Energy',
        title: 'Firmware Engineer',
        url: 'https://careers.advancedenergy.com/jobs/456',
      })
    ).toBe('Advanced Energy')
    expect(
      resolveCompanyName({
        company: 'Energy',
        title: 'Advanced Energy Firmware Engineer',
        url: 'https://www.linkedin.com/jobs/view/123',
      })
    ).toBe('Advanced Energy')
    expect(isJobBoardName('My Careers Future Singapore')).toBe(true)
    expect(isJobBoardName('MyCareersFuture')).toBe(true)
  })

  it('strips leading employer dashes, intern duplicates, and region suffixes', () => {
    expect(
      listingDisplayTitle(
        'Centre for Strategic Infocomm Technologies - Software Engineer Intern (IT Applications)'
      )
    ).toBe('Software Engineer Intern (IT Applications)')
    expect(
      listingDisplayTitle('Activate Interactive Pte Ltd - Intern - Software Engineering Intern')
    ).toBe('Software Engineering Intern')
    expect(listingDisplayTitle('Corporate360 - Data Scientists')).toBe('Data Scientists')
    expect(listingDisplayTitle('Backend Engineer in APAC')).toBe('Backend Engineer')
    expect(
      listingDisplayTitle('Full Stack Developer _DC_.NET + Angular_7 to 8 yrs')
    ).toBe('Full Stack Developer DC.NET + Angular')
    expect(listingDisplayTitle('Software Engineer_Full_Stack')).toBe('Software Engineer Full Stack')
    expect(listingDisplayTitle('_DC_.NET + Angular_7 to 8 yrs')).toBe('DC.NET + Angular')
    expect(listingDisplayTitle('Frontend Developer #1878')).toBe('Frontend Developer')
    expect(listingDisplayTitle('QA Engineer Req 4421')).toBe('QA Engineer')
  })

  it('title-cases shouting employers and keeps known acronyms', () => {
    expect(resolveCompanyName({ company: 'GRAB', title: 'Software Engineer' })).toBe('Grab')
    expect(resolveCompanyName({ company: 'VISA', title: 'Software Engineer' })).toBe('Visa')
    expect(resolveCompanyName({ company: 'DSO', title: 'Software Engineer' })).toBe(
      'DSO National Laboratories'
    )
    expect(resolveCompanyName({ company: 'CSIT', title: 'Software Engineer' })).toBe('CSIT')
    expect(resolveCompanyName({ company: 'Ez Link Pte Ltd', title: 'Software Engineer' })).toBe(
      'EZ-Link'
    )
    expect(resolveCompanyName({ company: 'Hcltech', title: 'Software Engineer' })).toBe('HCLTech')
    expect(resolveCompanyName({ company: 'Dbs Bank', title: 'Software Engineer' })).toBe('DBS Bank')
    expect(
      resolveCompanyName({ company: 'Telus Digital Ai Data Solutions', title: 'Data Scientist' })
    ).toBe('TELUS Digital AI Data Solutions')
    expect(resolveCompanyName({ company: 'OCBC', title: 'Data Scientist' })).toBe('OCBC')
    expect(resolveCompanyName({ company: 'SIX', title: 'Data Scientist' })).toBe('SIX')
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
      'Software Engineer'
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
