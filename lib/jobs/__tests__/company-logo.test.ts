import { describe, expect, it } from 'vitest'
import { companyDomain, companyInitial, companyLogoUrl } from '../company-logo'

describe('company logo helpers', () => {
  it('prefers the employer name over a listing-host favicon', () => {
    expect(
      companyDomain({
        url: 'https://targetjobs.co.uk/jobs/software-engineering-internship-2027-251975',
        company: 'Blocktech',
      })
    ).toBe('blocktech.com')
    expect(
      companyLogoUrl({
        url: 'https://www.thenewviews.com/meta-software-engineering-internship',
        company: 'Meta',
      })
    ).toContain('meta.com')
  })

  it('uses an explicit companyDomain from JobPosting when present', () => {
    expect(
      companyDomain({
        url: 'https://boards.greenhouse.io/acme/jobs/1',
        company: 'Acme',
        companyDomain: 'acme.com',
      })
    ).toBe('acme.com')
    expect(companyInitial('razorpay')).toBe('R')
  })
})
