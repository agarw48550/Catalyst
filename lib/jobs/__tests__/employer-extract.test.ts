import { describe, expect, it } from 'vitest'
import {
  employerFromGlassdoorUrl,
  employerFromInternSgUrl,
  employerFromLinkedInUrl,
  extractEmployerFromHtml,
  extractEmployerFromText,
} from '../employer-extract'
import { pageLooksDead, pageLooksLikeBlogOrArticle } from '../url-validate'

describe('employer extraction', () => {
  it('reads hiringOrganization and og:site_name', () => {
    const html = `
      <html><head>
        <meta property="og:site_name" content="Riverlane" />
        <script type="application/ld+json">
          {"@type":"JobPosting","title":"Software Engineering Internship","hiringOrganization":{"@type":"Organization","name":"Riverlane","url":"https://www.riverlane.com"}}
        </script>
      </head><body>Apply now</body></html>
    `
    expect(extractEmployerFromHtml(html).company).toBe('Riverlane')
    expect(extractEmployerFromHtml(html).companyDomain).toBe('riverlane.com')
  })

  it('finds employer phrases in page text', () => {
    expect(extractEmployerFromText('Join Riverlane as a Software Engineering Intern in Cambridge.')).toBe('Riverlane')
  })

  it('reads InternSG company slugs and ignores Glassdoor as employer', () => {
    expect(employerFromInternSgUrl('https://www.internsg.com/ncs/marketing-intern/')).toBe('NCS')
    expect(
      employerFromInternSgUrl('https://www.internsg.com/job/aid-pte-ltd-product-design-intern-61/')
    ).toBe('Aid Pte. Ltd.')
    expect(
      employerFromInternSgUrl(
        'https://www.internsg.com/job/lucky-enterprises-singapore-pte-ltd-graphic-product-design-intern/'
      )
    ).toBe('Lucky Enterprises Singapore Pte. Ltd.')
    expect(
      employerFromInternSgUrl(
        'https://www.internsg.com/job/bellman-foundry-software-engineer-intern/'
      )
    ).toBe('Bellman Foundry')
    expect(extractOgIgnored()).toBeNull()
    expect(
      extractEmployerFromHtml(
        '<html><head><meta property="og:site_name" content="Linked In Jobs" /></head><body>Job</body></html>'
      ).company
    ).toBe('')
  })

  it('reads Infineon from LinkedIn job-view slugs instead of Linked In Jobs', () => {
    expect(
      employerFromLinkedInUrl(
        'https://www.linkedin.com/jobs/view/software-engineering-intern-at-infineon-technologies-4295123456'
      )
    ).toBe('Infineon Technologies')
    expect(
      extractEmployerFromHtml(
        '<html><head><meta property="og:site_name" content="Linked In Jobs" /></head><body>Apply now</body></html>',
        {
          title: 'Software Engineering Intern',
          fallbackCompany: 'Linked In Jobs',
          url: 'https://www.linkedin.com/jobs/view/software-engineering-intern-at-infineon-technologies-4295123456',
        }
      ).company
    ).toBe('Infineon Technologies')
  })

  it('prefers og:site_name and rejects season/product Glassdoor slugs', () => {
    expect(
      employerFromGlassdoorUrl(
        'https://www.glassdoor.sg/job-listing/software-engineer-internship-summer-27-blocktech-netherlands-JV_IC3235921_KO0,40.htm'
      )
    ).toBe('Blocktech')
    expect(
      employerFromGlassdoorUrl(
        'https://www.glassdoor.sg/job-listing/software-engineering-intern-google-cloud-storage-google-JV_IC3235921_KO0,40.htm'
      )
    ).toBe('Google')
    expect(
      extractEmployerFromHtml(
        `<html><head>
          <meta property="og:site_name" content="Google Careers" />
          <script type="application/ld+json">
            {"@type":"JobPosting","title":"Software Engineering Intern","hiringOrganization":{"@type":"Organization","name":"Google","url":"https://careers.google.com"}}
          </script>
        </head><body>Apply now</body></html>`,
        {
          title: 'Software Engineering Intern',
          url: 'https://www.glassdoor.sg/job-listing/software-engineering-intern-google-cloud-storage-google-JV_IC3235921_KO0,40.htm',
        }
      ).company
    ).toBe('Google')
  })
})

function extractOgIgnored() {
  return extractEmployerFromHtml(
    '<html><head><meta property="og:site_name" content="Glassdoor" /></head><body>Job</body></html>'
  ).company || null
}

describe('expired and article rejection', () => {
  it('flags Applications closed / Expired targetjobs markup as dead', () => {
    expect(
      pageLooksDead(
        '<div class="badge">Expired</div><p>Applications closed: 06/11/2026</p><h1>Software Engineering Internship</h1>'
      )
    ).toBe(true)
  })

  it('rejects techgig career-advice article URLs', () => {
    expect(
      pageLooksLikeBlogOrArticle(
        '<html><body><p>5 min read</p><p>Written by Staff</p></body></html>',
        'https://content.techgig.com/career-advice/how-to-get-internship/articleshow/123.cms'
      )
    ).toBe(true)
  })
})
