import { describe, expect, it } from 'vitest'
import {
  extractListingContent,
  extractMainListingText,
  formatNotRemoteLabel,
  extractPostedDateFromHtml,
  formatPostedAgo,
  inferLocationFromText,
  isAggregatorLanding,
  isAggregatorListingTitle,
  looksLikeDateEmployer,
  isClosedOrStaleListing,
  isOlderThanSixMonths,
  isPlausibleLocation,
  isPreferredAtsHost,
  isSlugLikeSentence,
  isVerifiedRemoteListing,
  listingSourceScore,
  looksLikeAuthWall,
  looksLikeMultiPostingPage,
  parseFlexibleDate,
  parseJobPostingJsonLd,
  parseRelativeAgeMs,
  resolveCandidateLocation,
  sanitizeLocationValue,
  scoreAndKeepSentences,
  titleMatchesPollField,
  wantsRemoteSearch,
} from '../listing-extract'
import { isSearchIndexUrl, looksLikeUnsafeOrNonListing } from '../listing-text'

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
    // Internship start dates alone are not "posted" ages — undated ATS must stay.
    expect(
      isClosedOrStaleListing({
        description: 'Start date: 3 Nov 2025. Marketing internship in Singapore.',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(false)
  })
})

describe('location inference', () => {
  it('reads Taguig from a title when JSON-LD location is missing', () => {
    expect(inferLocationFromText('Marketing Intern Taguig, Philippines')).toMatch(/Taguig/i)
    expect(
      resolveCandidateLocation({
        location: '',
        title: 'Marketing Intern Taguig, Philippines',
        description: 'Support the marketing team.',
        pollWantsRemote: false,
      }).location
    ).toMatch(/Taguig/i)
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

  it('accepts TELECOMMUTE or body remote/WFH, not title-only or hybrid', () => {
    expect(
      resolveCandidateLocation({
        location: '',
        title: 'Remote Data Analyst — NTT DATA',
        description: 'Fully remote data analyst role. Analyze datasets for enterprise clients.',
        jsonLdRemote: false,
        pollWantsRemote: true,
      })
    ).toMatchObject({ isRemote: true, verifiedRemote: true, location: 'Remote' })

    expect(
      resolveCandidateLocation({
        location: '',
        title: 'Data Analyst',
        description: 'Support reporting for a distributed team.',
        jsonLdRemote: true,
        pollWantsRemote: true,
      })
    ).toMatchObject({ isRemote: true, verifiedRemote: true })

    // Title says Remote but body does not — not verified
    expect(
      isVerifiedRemoteListing({
        title: 'Remote Data Analyst — NTT DATA',
        description: 'Analyze datasets for enterprise clients.',
      })
    ).toBe(false)

    // BESTELL-style hybrid in Singapore must not claim remote
    expect(
      resolveCandidateLocation({
        location: 'Ubi, Singapore',
        title: 'Design Intern',
        description: 'Hybrid internship based in our Ubi office in Singapore. Remote days available some weeks.',
        pollWantsRemote: false,
      })
    ).toMatchObject({
      verifiedRemote: false,
      location: 'Ubi, Singapore',
    })
    expect(
      resolveCandidateLocation({
        location: 'Ubi, Singapore',
        title: 'Design Intern',
        description: 'Hybrid internship based in our Ubi office in Singapore.',
        pollWantsRemote: false,
      }).location
    ).not.toMatch(/^remote$/i)
  })
})

describe('location plausibility', () => {
  it('rejects description prose and office crumbs as locations', () => {
    expect(
      isPlausibleLocation('Grab One North Singapore office. The Crit')
    ).toBe(false)
    expect(sanitizeLocationValue('Grab One North Singapore office. The Crit')).toBe('Singapore')
  })

  it('rejects job categories like Graphic Design as locations', () => {
    expect(isPlausibleLocation('Graphic Design')).toBe(false)
    expect(inferLocationFromText('Join our graphic design team in Graphic Design.')).toBe('')
    expect(
      resolveCandidateLocation({
        location: 'Graphic Design',
        description: 'A graphic design internship supporting brand campaigns.',
        pollWantsRemote: false,
      }).location
    ).toBe('')
    expect(isPlausibleLocation('Singapore')).toBe(true)
    expect(isPlausibleLocation('Chicago, IL')).toBe(true)
    expect(
      resolveCandidateLocation({
        location: 'Singapore',
        description: 'Design intern in Singapore',
        locationFromJsonLd: true,
        pollWantsRemote: false,
      }).location
    ).toBe('Singapore')
  })
})

describe('leftover FAQ / LinkedIn cleanup', () => {
  it('strips orphaned FAQ colon fragments and LinkedIn criteria leftovers', () => {
    const stripeFaq =
      ': This is approximately a 3-month internship. : The role is paid and based in Singapore. You will support product design work.'
    const cleaned = scoreAndKeepSentences(stripeFaq)
    expect(cleaned).toMatch(/support product design|3-month internship|based in Singapore/i)
    expect(cleaned).not.toMatch(/^:\s/)
    expect(cleaned).not.toMatch(/\s:\s+The role/)

    const linkedIn =
      'email us at Email Subject: Intern inquiry. Seniority level Internship Employment type Internship. You will design campaign assets for the brand team.'
    const linkedInClean = scoreAndKeepSentences(linkedIn)
    expect(linkedInClean).toMatch(/design campaign assets/i)
    expect(linkedInClean).not.toMatch(/Seniority level|Employment type|Email Subject/i)
  })
})

describe('relative age down-rank', () => {
  it('parses LinkedIn 1 year ago and marks listings older than ~6 months', () => {
    expect(parseRelativeAgeMs('Posted 1 year ago on LinkedIn')).toBeGreaterThan(1000 * 60 * 60 * 24 * 180)
    expect(
      isOlderThanSixMonths({
        description: 'Posted 1 year ago. Join our team.',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        title: 'Software Engineering Intern',
        description: 'June 2025 · Activate Interactive · Singapore',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        title: 'Software Engineering Intern',
        description: 'Posted: 10 November 2026. Join Activate Interactive in Singapore.',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(false)
    // Undated ATS: cohort/start mentions must NOT invent a posted date.
    expect(
      isClosedOrStaleListing({
        title: 'Software Engineer Intern (IT Applications)',
        description:
          'Join CSIT. Mentorship from May 2024 cohort alumni. Flexible start date in Singapore.',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(false)
    expect(
      formatPostedAgo({
        datePosted: '2026-12-01',
        now: Date.parse('2026-12-19'),
      })
    ).toMatch(/Posted .* ago/)
    expect(
      extractPostedDateFromHtml(
        '<html><body><script>window.__GR = {"updated_at":"2026-12-10T08:00:00.000Z"}</script>Posted 3 days ago</body></html>'
      )
    ).toMatch(/^2026-12-10/)
    expect(
      isClosedOrStaleListing({
        title: 'Software Engineering Intern',
        description: 'Join Activate Interactive for a software internship in Singapore.',
        datePosted: '2025-06-30',
        now: Date.parse('2026-12-19'),
      })
    ).toBe(true)
    expect(
      listingSourceScore({
        url: 'https://www.linkedin.com/jobs/view/1',
        title: 'Design Intern',
        description: '1 year ago',
        source: 'web',
      })
    ).toBeLessThan(
      listingSourceScore({
        url: 'https://www.linkedin.com/jobs/view/2',
        title: 'Design Intern',
        description: 'Posted 2 weeks ago',
        source: 'web',
      })
    )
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

describe('search-index URLs and title relevance', () => {
  it('rejects Indeed /q- search pages, LinkedIn search, Glassdoor SRCH_, and course aggregators', () => {
    expect(
      isSearchIndexUrl('https://www.indeed.com/q-data-analyst-internship-remote-usa-jobs.html')
    ).toBe(true)
    expect(isSearchIndexUrl('https://www.linkedin.com/jobs/search/?keywords=data')).toBe(true)
    expect(
      isSearchIndexUrl('https://www.glassdoor.com/Job/jobs-SRCH_IL.0,13_IC1147401.htm')
    ).toBe(true)
    expect(isAggregatorLanding('https://www.indeed.com/q-data-analyst-internship-remote-usa-jobs.html')).toBe(
      true
    )
    expect(
      looksLikeUnsafeOrNonListing({
        title: 'Tata Launched Free Data Analyst Online Internship Program - Course Jo…',
        url: 'https://courses.example.com/tata-data-analyst',
        description: 'Enroll free',
      })
    ).toBe(true)
  })

  it('rejects plural Jobs/Internships aggregator landings like Jobfound, NoDesk, InternEarn', () => {
    expect(
      isAggregatorListingTitle('Remote Data Analyst Jobs — Work From Home (2026) | Jobfound')
    ).toBe(true)
    expect(isAggregatorListingTitle('Remote Data Analyst Jobs - NoDesk')).toBe(true)
    expect(isAggregatorListingTitle('Remote IT & Software Internships')).toBe(true)
    expect(
      isAggregatorLanding(
        'https://jobfound.com/remote-data-analyst',
        'Remote Data Analyst Jobs — Work From Home (2026) | Jobfound'
      )
    ).toBe(true)
    expect(isAggregatorListingTitle('Remote Data Analyst at NTT DATA')).toBe(false)
    expect(
      isAggregatorListingTitle('Software Engineer Internship Full Time Jobs in Singapore - Dec 2026')
    ).toBe(true)
    expect(isAggregatorListingTitle('Software Engineering Intern Jobs in Singapore - Dec 2026')).toBe(
      true
    )
    expect(looksLikeDateEmployer('Dec 2026')).toBe(true)
    expect(looksLikeDateEmployer('Grab')).toBe(false)
    expect(
      isAggregatorLanding(
        'https://sg.jobstreet.com/software-engineer-internship-jobs',
        'Software Engineer Internship Full Time Jobs in Singapore - Dec 2026',
        'Dump of several jobs',
        'Dec 2026'
      )
    ).toBe(true)
    expect(isSearchIndexUrl('https://sg.jobstreet.com/software-engineering-intern-jobs')).toBe(true)
    expect(isSearchIndexUrl('https://www.jobstreet.com.sg/en/jobs-in-singapore')).toBe(true)
    expect(isSearchIndexUrl('https://www.linkedin.com/jobs/view/software-engineer-at-grab-4011001001')).toBe(
      false
    )
    expect(
      isAggregatorLanding(
        'https://www.linkedin.com/jobs/view/data-scientist-at-hcltech-4022002002',
        'Data Scientist Jobs in Singapore',
        'Enterprise ML in Singapore.',
        'HCLTech'
      )
    ).toBe(false)
    expect(
      isAggregatorListingTitle(
        'Full Stack Software Engineer (Multiple vacancies, Islandwide locations) Engineering Jobs Singapore | My Careers Future Singapore'
      )
    ).toBe(true)
    expect(
      isAggregatorLanding(
        'https://www.mycareersfuture.gov.sg/',
        'Full Stack Software Engineer (Multiple vacancies, Islandwide locations) Engineering Jobs Singapore | My Careers Future Singapore',
        'MyCareersFuture is a national job portal.',
        'My Careers Future Singapore'
      )
    ).toBe(true)
    expect(
      isAggregatorLanding(
        'https://www.mycareersfuture.gov.sg/home',
        'Full Stack Software Engineer (Multiple vacancies, Islandwide locations) Engineering Jobs Singapore | MyCareersFuture Singapore',
        'A national job portal by the Singapore Government.',
        ''
      )
    ).toBe(true)
    expect(
      formatPostedAgo({
        datePosted: '2022-01-27T04:22:24.961Z',
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toBeNull()
    expect(isSearchIndexUrl('https://www.mycareersfuture.gov.sg/')).toBe(true)
    expect(
      looksLikeMultiPostingPage(
        'Apply now Data Analyst. View job Designer. See listing Engineer. Open positions this week.'
      )
    ).toBe(true)
  })

  it('requires poll role keywords in the listing title', () => {
    expect(titleMatchesPollField('Data Analyst Intern', 'data analyst')).toBe(true)
    expect(titleMatchesPollField('Remote Data Analyst — NTT DATA', 'data analyst')).toBe(true)
    expect(titleMatchesPollField('Software Engineer Intern', 'underwater basket weaving')).toBe(false)
    expect(titleMatchesPollField('Basket Weaving Intern', 'underwater basket weaving')).toBe(true)
    expect(titleMatchesPollField('Backend Engineer', 'software engineering')).toBe(true)
    expect(titleMatchesPollField('Full Stack Developer', 'software engineering')).toBe(true)
    expect(titleMatchesPollField('Full Stack Intern', 'software engineering')).toBe(true)
    expect(titleMatchesPollField('Software Engineer', 'software engineering')).toBe(true)
    expect(titleMatchesPollField('Data Scientist', 'data science')).toBe(true)
    expect(titleMatchesPollField('Machine Learning Engineer', 'data science')).toBe(true)
    expect(titleMatchesPollField('MLOps Engineer', 'data science')).toBe(true)
    expect(titleMatchesPollField('Applied Scientist', 'data science')).toBe(true)
  })
})

describe('application deadlines', () => {
  it('drops listings whose Application Deadline is already past', () => {
    expect(parseFlexibleDate('10th September 2025')).toBe(
      Date.UTC(2025, 8, 10, 23, 59, 59)
    )
    expect(
      isClosedOrStaleListing({
        description:
          'Data Analyst Internship - Work From Home. Application Deadline: 10th September 2025. You will support reporting.',
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toBe(true)
    expect(
      isClosedOrStaleListing({
        description: 'Apply by 15th March 2027 for this data analyst internship.',
        now: Date.parse('2026-12-19T00:00:00.000Z'),
      })
    ).toBe(false)
  })
})

describe('summary quality', () => {
  it('rejects slug-like and checkmark perk summaries', () => {
    expect(
      isSlugLikeSentence('data analyst internship remote usa jobs $20 an hour')
    ).toBe(true)
    const perks =
      'You will receive: ✔ Hands-on training ✔ Certificate ✔ Mentorship. You will analyze weekly dashboards for the ops team.'
    const cleaned = scoreAndKeepSentences(perks)
    expect(cleaned).toMatch(/analyze weekly dashboards/i)
    expect(cleaned).not.toMatch(/✔|Hands-on training/)
  })

  it('strips Stripe FAQ headings and 18@OCT metadata runs', () => {
    const stripe =
      '· How long is the internship This is approximately a 3-month internship. You will support product design work.'
    const stripeClean = scoreAndKeepSentences(stripe)
    expect(stripeClean).toMatch(/3-month internship|support product design/i)
    expect(stripeClean).not.toMatch(/^·|How long is the internship/i)

    const oct =
      '–Singapore $800 - $1,000 per month Internship No experience required SG Responsibilities Menu Design for cafe boards. You will design weekly menus.'
    const octClean = scoreAndKeepSentences(oct)
    expect(octClean).toMatch(/design weekly menus|Menu Design/i)
    expect(octClean).not.toMatch(/^–Singapore|No experience required SG/i)
  })
})
