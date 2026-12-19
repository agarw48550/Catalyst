import { describe, expect, it } from 'vitest'
import { companyDomain, companyInitial, companyLogoUrl } from '../company-logo'

describe('company logo helpers', () => {
  it('uses the employer host from a posting URL', () => {
    expect(companyDomain({ url: 'https://boards.greenhouse.io/acme/jobs/1', company: 'Acme' })).toBe(
      'acme.com'
    )
    expect(companyLogoUrl({ url: 'https://careers.blocktech.example/jobs/9', company: 'Blocktech' })).toContain(
      'careers.blocktech.example'
    )
  })

  it('falls back to a company.com guess when the listing is on an aggregator', () => {
    expect(companyDomain({ url: 'https://www.adzuna.in/land/ad/123', company: 'Razorpay' })).toBe('razorpay.com')
    expect(companyInitial('razorpay')).toBe('R')
  })
})
