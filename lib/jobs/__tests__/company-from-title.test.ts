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
})
