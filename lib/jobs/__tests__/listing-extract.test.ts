import { describe, expect, it } from 'vitest'
import {
  extractListingContent,
  extractMainListingText,
  formatNotRemoteLabel,
  isAggregatorLanding,
  isPreferredAtsHost,
  listingSourceScore,
  parseJobPostingJsonLd,
  resolveCandidateLocation,
  wantsRemoteSearch,
} from '../listing-extract'

const STRIPE_JUNK =
  'apply on stripe. · Java Programming and Software Engineering Fundamentals Frequently asked questions… We build payments APIs for developers worldwide.'

const LINKEDIN_JUNK = 'Sign in to tailor your resume Data Analyst role supporting growth marketing.'

const IAGORA_JUNK =
  'Home Internship Apprenticeship Graduate job Companies … Work > Internships > Marketing intern in Paris. 248 Visits | 0 Applicants Register or Login to apply'

const JORA_JUNK = '3d ago, from Prosple View or apply for job Junior analyst supporting reporting teams.'

describe('parseJobPostingJsonLd', () => {
  it('reads schema.org JobPosting fields including TELECOMMUTE', () => {
    const html = `
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": "Data Analyst",
        "description": "<p>Analyze product metrics for a remote team. Work with SQL and dashboards.</p><p>Extra paragraph ignored later.</p><p>Third sentence stays.</p><p>Fourth should be cut.</p>",
        "hiringOrganization": { "@type": "Organization", "name": "Acme Analytics" },
        "jobLocationType": "TELECOMMUTE",
        "jobLocation": {
          "@type": "Place",
          "address": { "@type": "PostalAddress", "addressLocality": "Bengaluru", "addressCountry": "IN" }
        },
        "datePosted": "2026-12-01",
        "baseSalary": {
          "@type": "MonetaryAmount",
          "currency": "INR",
          "value": { "@type": "QuantitativeValue", "value": 600000 }
        }
      }
      </script>
      <nav>Home Jobs Careers</nav>
    `
    const parsed = parseJobPostingJsonLd(html)
    expect(parsed).not.toBeNull()
    expect(parsed?.title).toBe('Data Analyst')
    expect(parsed?.company).toBe('Acme Analytics')
    expect(parsed?.location).toContain('Bengaluru')
    expect(parsed?.remote).toBe(true)
    expect(parsed?.datePosted).toBe('2026-12-01')
    expect(parsed?.salary).toContain('600000')
    expect(parsed?.description.split(/(?<=[.!?])\s+/).length).toBeLessThanOrEqual(3)
    expect(parsed?.description).not.toMatch(/Home Jobs/i)
  })
})

describe('extractMainListingText / extractListingContent', () => {
  it('strips Round 9 chrome fixtures and keeps a short role summary', () => {
    expect(extractMainListingText(STRIPE_JUNK)).not.toMatch(/Frequently asked questions|Java Programming/i)
    expect(extractMainListingText(STRIPE_JUNK)).toMatch(/payments APIs/i)

    expect(extractMainListingText(LINKEDIN_JUNK)).not.toMatch(/Sign in to tailor/i)
    expect(extractMainListingText(LINKEDIN_JUNK)).toMatch(/Data Analyst/i)

    expect(extractMainListingText(IAGORA_JUNK)).not.toMatch(/248 Visits|Register or Login|Home Internship/i)
    expect(extractMainListingText(IAGORA_JUNK)).toMatch(/Marketing intern/i)

    expect(extractMainListingText(JORA_JUNK)).not.toMatch(/Prosple|3d ago|View or apply/i)
    expect(extractMainListingText(JORA_JUNK)).toMatch(/Junior analyst/i)
  })

  it('prefers JSON-LD over noisy page text', () => {
    const raw = `
      <script type="application/ld+json">
      {"@type":"JobPosting","title":"Intern","description":"Build features with mentors.","hiringOrganization":{"name":"Stripe"},"jobLocationType":"TELECOMMUTE"}
      </script>
      ${STRIPE_JUNK}
    `
    const extracted = extractListingContent(raw)
    expect(extracted.source).toBe('jsonld')
    expect(extracted.company).toBe('Stripe')
    expect(extracted.description).toMatch(/Build features/i)
    expect(extracted.description).not.toMatch(/Frequently asked questions/i)
  })
})

describe('remote honesty helpers', () => {
  it('labels non-remote locations for Remote searches', () => {
    expect(wantsRemoteSearch({ location: 'Remote', workplace: 'any' })).toBe(true)
    expect(formatNotRemoteLabel('Chicago, IL')).toBe('Not remote: Chicago, IL')
    expect(
      resolveCandidateLocation({
        location: 'Chicago, IL',
        description: 'Office-based analyst',
        pollWantsRemote: true,
      })
    ).toEqual({
      location: 'Not remote: Chicago, IL',
      isRemote: false,
      verifiedRemote: false,
    })
    expect(
      resolveCandidateLocation({
        location: 'Remote - US',
        description: 'Fully remote data role',
        pollWantsRemote: true,
      }).verifiedRemote
    ).toBe(true)
  })
})

describe('aggregator vs ATS ranking', () => {
  it('drops Hiring Alert / Apply Today aggregator landings', () => {
    expect(
      isAggregatorLanding(
        'https://apply.jobnewspost.com/listing/1',
        'Data Analyst Hiring Alert » Apply Today'
      )
    ).toBe(true)
    expect(isAggregatorLanding('https://boards.greenhouse.io/acme/jobs/1', 'Data Analyst')).toBe(false)
    expect(isPreferredAtsHost('https://jobs.lever.co/acme/abc')).toBe(true)
    expect(
      listingSourceScore({
        url: 'https://boards.greenhouse.io/acme/jobs/1',
        title: 'Data Analyst',
        source: 'web',
      })
    ).toBeGreaterThan(
      listingSourceScore({
        url: 'https://apply.jobnewspost.com/x',
        title: 'Hiring Alert Apply Now!',
        source: 'web',
      })
    )
  })
})
