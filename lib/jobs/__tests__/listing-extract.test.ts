import { describe, expect, it } from 'vitest'
import {
  extractListingContent,
  extractMainListingText,
  formatNotRemoteLabel,
  isAggregatorLanding,
  isClosedOrStaleListing,
  isPreferredAtsHost,
  listingSourceScore,
  looksLikeAuthWall,
  parseJobPostingJsonLd,
  resolveCandidateLocation,
  scoreAndKeepSentences,
  wantsRemoteSearch,
} from '../listing-extract'

const STRIPE_JUNK =
  'apply on stripe. · Java Programming and Software Engineering Fundamentals Frequently asked questions… We build payments APIs for developers worldwide.'

const JORA_WALL =
  'Sign in;)Menu;) Sign in Are you a jobseeker or an employer? Create an account to continue. Get Jora app for the latest jobs.'

const LINKEDIN_WALL =
  'Be among the first 25 applicants. Sign in to access AI-powered advices for this role. User Agreement, Privacy Policy'

const INTERNSG_CHROME =
  'An independent directory · Est. 2026 · Singapore Refreshed hourly. Sponsor Us. Share. Marketing intern supporting campaigns in Singapore.'

const TRADERMATH_NAV =
  '321 Dashboard PracticeFirmsRole tracks LibraryQuestions Log inSign up Join our quant internship to model markets.'

const IAGORA_MD = 'Help our product team ship features ](/images/work/heart.png) for interns.'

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
    expect(parsed?.description).not.toMatch(/Home Jobs/i)
  })
})

describe('auth wall detection and fallbacks', () => {
  it('detects Jora and LinkedIn wall copy from the Round 10 fixtures', () => {
    expect(looksLikeAuthWall(JORA_WALL)).toBe(true)
    expect(looksLikeAuthWall(LINKEDIN_WALL)).toBe(true)
    expect(looksLikeAuthWall('We are hiring a junior analyst to support reporting in Singapore.')).toBe(
      false
    )
  })

  it('falls back to the provider snippet when the live page is a wall', () => {
    const extracted = extractListingContent(JORA_WALL, {
      snippet: 'Junior data analyst supporting weekly reporting for a Singapore fintech.',
      title: 'Junior Data Analyst',
    })
    expect(extracted.description).toMatch(/Junior data analyst|reporting/i)
    expect(extracted.description).not.toMatch(/Sign in|jobseeker|Get Jora app/i)
    expect(extracted.source).toBe('snippet')
  })

  it('falls back to title when both page and snippet are walls', () => {
    const extracted = extractListingContent(LINKEDIN_WALL, {
      snippet: LINKEDIN_WALL,
      title: 'Data Analyst',
    })
    expect(extracted.description).toBe('Data Analyst')
    expect(extracted.source).toBe('title')
    expect(extracted.description).not.toMatch(/Be among the first|User Agreement/i)
  })

  it('prefers og:description over readability when JSON-LD is missing', () => {
    const html = `
      <html><head>
        <meta property="og:description" content="Grow with our Singapore product team as a design intern." />
      </head><body>
        <nav>An independent directory · Est. 2026 · Singapore Refreshed hourly Sponsor Us Share</nav>
        <p>Random chrome</p>
      </body></html>
    `
    const extracted = extractListingContent(html, { title: 'Design Intern' })
    expect(extracted.source).toBe('og')
    expect(extracted.description).toMatch(/design intern/i)
    expect(extracted.description).not.toMatch(/Sponsor Us|Refreshed hourly/i)
  })
})

describe('chrome scoring and markdown leftovers', () => {
  it('strips Internship.sg / Tradermath chrome and iAgora markdown image syntax', () => {
    expect(extractMainListingText(INTERNSG_CHROME)).toMatch(/Marketing intern/i)
    expect(extractMainListingText(INTERNSG_CHROME)).not.toMatch(/Sponsor Us|Refreshed hourly|independent directory/i)

    expect(scoreAndKeepSentences(TRADERMATH_NAV)).toMatch(/quant internship|model markets/i)
    expect(scoreAndKeepSentences(TRADERMATH_NAV)).not.toMatch(/PracticeFirms|LibraryQuestions|Log inSign up/i)

    expect(scoreAndKeepSentences(IAGORA_MD)).toMatch(/product team/i)
    expect(scoreAndKeepSentences(IAGORA_MD)).not.toMatch(/\/images\/work\/heart/)
  })

  it('still cleans Round 9 leftovers via readability', () => {
    expect(extractMainListingText(STRIPE_JUNK)).toMatch(/payments APIs/i)
    expect(extractMainListingText(STRIPE_JUNK)).not.toMatch(/Frequently asked questions/i)
  })
})

describe('closed and stale listings', () => {
  it('drops closed copy and listings older than ~6 months', () => {
    expect(
      isClosedOrStaleListing({
        description: 'No longer accepting applications for this internship.',
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        description: 'This position is already closed. Thanks for your interest.',
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        description: 'Join our team in Singapore.',
        datePosted: '2022-03-01',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        description: 'Join our team in Singapore.',
        datePosted: '2026-10-01',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(false)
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
