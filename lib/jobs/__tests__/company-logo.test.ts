import { describe, expect, it } from 'vitest'
import { companyDomain, companyInitial, companyLogoUrl } from '../company-logo'

describe('company logo helpers', () => {
  it('never invents a .com domain from a job title-like company string', () => {
    expect(
      companyDomain({
        url: 'https://targetjobs.co.uk/jobs/software-engineering-internship-2027-251975',
        company: 'Software Engineering Internship 2027',
      })
    ).toBeNull()
    expect(
      companyLogoUrl({
        url: 'https://www.thenewviews.com/meta-software-engineering-internship',
        company: 'Meta software engineering internship',
      })
    ).toBeNull()
  })

  it('uses an explicit employer domain when present', () => {
    expect(
      companyDomain({
        url: 'https://boards.greenhouse.io/acme/jobs/1',
        company: 'Acme',
        companyDomain: 'acme.com',
      })
    ).toBe('acme.com')
    expect(companyInitial('Riverlane')).toBe('R')
    expect(companyInitial('Employer on listing')).toBe('?')
    expect(companyInitial('CSIT')).toBe('C')
  })
})
