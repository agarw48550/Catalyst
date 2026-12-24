import { describe, expect, it } from 'vitest'
import {
  cleanListingText,
  looksLikeUnsafeOrNonListing,
  redactContactDetails,
  repairGluedWords,
} from '../listing-text'

describe('cleanListingText', () => {
  it('keeps C# / F# tokens and repairs (C ) titles', () => {
    expect(cleanListingText('Software Engineer (C#)')).toBe('Software Engineer (C#)')
    expect(cleanListingText('Software Engineer (C )')).toBe('Software Engineer (C#)')
    expect(cleanListingText('F# developer')).toBe('F# developer')
  })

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

  it('strips Round 9 page-chrome fixtures without eating the role prose', () => {
    expect(
      cleanListingText(
        'apply on stripe. · Java Programming and Software Engineering Fundamentals Frequently asked questions…'
      )
    ).not.toMatch(/Frequently asked questions|Java Programming/i)
    expect(cleanListingText('Sign in to tailor your resume')).not.toMatch(/Sign in to tailor/i)
    expect(
      cleanListingText(
        'Home Internship Apprenticeship Graduate job Companies Work > Internships > 248 Visits | 0 Applicants Register or Login to apply'
      )
    ).not.toMatch(/248 Visits|Register or Login|Work > Internships/i)
    expect(cleanListingText('3d ago, from Prosple View or apply for job')).not.toMatch(
      /Prosple|3d ago|View or apply/i
    )
  })

  it('blocks jobnewspost and Hiring Alert aggregator titles', () => {
    expect(
      looksLikeUnsafeOrNonListing({
        title: 'Data Analyst Hiring Alert » Apply Today',
        url: 'https://apply.jobnewspost.com/jobs/1',
        description: 'Apply now',
      })
    ).toBe(true)
  })

  it('repairs InternSG headings glued to the next sentence', () => {
    expect(cleanListingText('About UsInnovate Create Elevate')).toBe('About Us Innovate Create Elevate')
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

  it('repairs glued lowercase phrases such as ourlow latency', () => {
    expect(repairGluedWords('ourlow latency systems')).toBe('our low latency systems')
    expect(cleanListingText('Build ourlow latency APIs')).toContain('our low latency')
  })
})
