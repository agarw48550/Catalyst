import { describe, expect, it } from 'vitest'
import {
  cleanListingText,
  looksLikeUnsafeOrNonListing,
  redactContactDetails,
} from '../listing-text'

describe('cleanListingText', () => {
  it('cleans the Round 7 QA scraped strings', () => {
    expect(cleanListingText('projects. # Key Highlights - Programme…')).toBe(
      'projects. Key Highlights - Programme…'
    )
    expect(
      cleanListingText('\\ Squarepoint Capital # Intern Software Developer - Singapore - 2027')
    ).toBe('Squarepoint Capital Intern Software Developer - Singapore - 2027')
    expect(cleanListingText('Loading… Yes. This intern')).toBe('This intern')
    expect(
      cleanListingText(
        'Role summary. Upskill Build the skills for this role Recommended courses … Coursera Enrol →'
      )
    ).toBe('Role summary.')
  })

  it('strips Coursera-less course upsell blocks and orphan Yes. tokens', () => {
    expect(
      cleanListingText(
        'IBM IBM Full Stack Software Developer Certificate Professional Certificate· Enrol Duke University … Beginner· Enrol'
      )
    ).toBe('')
    expect(
      cleanListingText('object-oriented programming. Yes. This internship offer')
    ).toBe('object-oriented programming. This internship offer')
  })

  it('redacts emails and phone numbers', () => {
    expect(redactContactDetails('Email me at teen.jobs@gmail.com please')).toBe(
      'Email me at [email hidden] please'
    )
    expect(redactContactDetails('Call +91 98765 43210 today')).toBe('Call [phone hidden] today')
  })
})

describe('looksLikeUnsafeOrNonListing', () => {
  it('blocks Facebook posts and personal Gmail recruitment spam', () => {
    expect(
      looksLikeUnsafeOrNonListing({
        title: 'Oladapo Olawale on Facebook: "REMOTE RECRUITMENT DATA ANALYST…"',
        url: 'https://www.facebook.com/groups/123/posts/456',
        description: 'Send CV to recruiter.jobs@gmail.com',
      })
    ).toBe(true)
  })

  it('blocks job-blog aggregators like Barristery', () => {
    expect(
      looksLikeUnsafeOrNonListing({
        title: 'Data Analyst Job 2026 - Apply Online',
        url: 'https://barristery.in/jobs/data-analyst-2026',
        description: 'Apply Online for this opening',
      })
    ).toBe(true)
  })

  it('allows real job board listings', () => {
    expect(
      looksLikeUnsafeOrNonListing({
        title: 'Design Intern',
        url: 'https://jobs.example.com/design-intern',
        description: 'Join our product team in Bengaluru',
      })
    ).toBe(false)
  })
})
