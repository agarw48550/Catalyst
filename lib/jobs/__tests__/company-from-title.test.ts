import { describe, expect, it } from 'vitest'
import { companyFromTitle, resolveCompanyName } from '../company-from-title'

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
})
