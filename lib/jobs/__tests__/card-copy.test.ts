import { describe, expect, it } from 'vitest'
import { buildCardCopy, dedupeMatchCards } from '../card-copy'

describe('job card copy', () => {
  it('strips recruiter chrome, repeated titles, and apply-now dumps', () => {
    const copy = buildCardCopy({
      title: 'Data Analyst Internship',
      details:
        'For Recruiters Sign in Apply now Posted 2 days ago Data Analyst Internship Data Analyst Internship. You will clean survey data and build weekly reports for the product team. Apply now Requirements: SQL and Excel. Apply now',
      location: 'Singapore',
    })
    expect(copy.summary).toMatch(/survey data|weekly reports/i)
    expect(copy.summary).not.toMatch(/For Recruiters|Sign in/i)
    expect(copy.summary.match(/Data Analyst Internship/gi)?.length || 0).toBeLessThan(2)
    expect(copy.facts.location).toBe('Singapore')
  })

  it('dedupes two cards for the same company role', () => {
    const kept = dedupeMatchCards([
      { title: 'Data Analyst Internship | Blocktech', company: 'Blocktech', url: 'https://a.example/1' },
      { title: 'Data Analyst Internship | Blocktech', company: 'Blocktech', url: 'https://b.example/2' },
      { title: 'Design Intern', company: 'Paperfold', url: 'https://c.example/3' },
    ])
    expect(kept).toHaveLength(2)
    expect(kept[0].company).toBe('Blocktech')
  })

  it('dedupes the same role when employer/title chrome differs', () => {
    const kept = dedupeMatchCards([
      {
        title: 'Intern Software Developer – Singapore – 2027 at Squarepoint Capital',
        company: 'Squarepoint Capital',
        url: 'https://boards.greenhouse.io/squarepoint/jobs/1',
      },
      {
        title: 'Job Application for Intern Software Developer – Singapore – 2027 at Squarepoint Capital',
        company: 'Singapore - 2027 at Squarepoint Capital · Singapore',
        url: 'https://boards.greenhouse.io/squarepoint/jobs/1?gh_src=x',
      },
      {
        title: 'Software Engineer Intern',
        company: '[phone hidden]',
        url: 'https://jobs.lever.co/garena/abc',
      },
      {
        title: 'Software Engineer Intern at Garena',
        company: 'Garena',
        url: 'https://jobs.lever.co/garena/abc?utm=1',
      },
    ])
    expect(kept).toHaveLength(2)
    expect(kept.map((item) => item.url)).toEqual([
      'https://boards.greenhouse.io/squarepoint/jobs/1',
      'https://jobs.lever.co/garena/abc',
    ])
  })

  it('dedupes the same listing URL with tracking noise', () => {
    const kept = dedupeMatchCards([
      {
        title: 'SWE Intern',
        company: 'Acme',
        url: 'https://www.digitalsolutiontech.in/jobs/1?utm_source=x',
      },
      {
        title: 'SWE Intern',
        company: 'Acme',
        url: 'https://digitalsolutiontech.in/jobs/1',
      },
    ])
    expect(kept).toHaveLength(1)
  })

  it('dedupes LVMH locale URLs that share a job id', () => {
    const kept = dedupeMatchCards([
      {
        title: 'Finance Intern',
        company: 'LVMH',
        url: 'https://www.lvmh.com/en/jobs/FRSH01078',
      },
      {
        title: 'Finance Intern',
        company: 'LVMH',
        url: 'https://www.lvmh.com/it/jobs/FRSH01078',
      },
    ])
    expect(kept).toHaveLength(1)
  })

  it('repairs InternSG headings glued to the next word and drops repeated sentences', () => {
    const copy = buildCardCopy({
      title: 'Full Stack Developer Intern',
      details:
        'About UsInnovate Create Elevate. Support the development team. Support the development team. Build APIs with Node.',
      location: 'Singapore',
    })
    expect(copy.full).toMatch(/About Us Innovate/)
    expect(copy.summary).toMatch(/Support the development team|Build APIs/i)
    expect(copy.summary.match(/Support the development team/gi)?.length || 0).toBeLessThan(2)
  })

  it('trims LinkedIn similar-jobs dumps without deleting the role summary', () => {
    const copy = buildCardCopy({
      title: 'Software Engineer in Singapore, Singapore',
      details:
        'Design APIs and services for wealth clients at Julius Baer. Similar jobs Software Engineer at Google Singapore Backend Engineer at Meta Singapore People also viewed more roles nearby.',
      location: 'Singapore',
    })
    expect(copy.summary).toMatch(/Design APIs and services/i)
    expect(copy.summary).not.toMatch(/Similar jobs|Google Singapore|Meta Singapore|People also viewed/i)
    expect(copy.full).not.toMatch(/Similar jobs|People also viewed/i)
  })

  it('trims HCLTech similar-job rails after the role summary', () => {
    const copy = buildCardCopy({
      title: 'Data Scientist',
      details:
        'Build forecasting models for retail clients at HCLTech in Singapore. Other similar jobs Data Analyst - Acme - Singapore Backend Engineer - Contoso - Singapore ML Engineer - Fabrikam - Singapore',
      location: 'Singapore',
    })
    expect(copy.summary).toMatch(/forecasting models|HCLTech/i)
    expect(copy.summary).not.toMatch(/Other similar jobs|Contoso|Fabrikam/i)
    expect(copy.full).not.toMatch(/Other similar jobs|Contoso|Fabrikam/i)
  })

  it('strips Related Posts dumps, mid-list starts, and title-echo descriptions', () => {
    const related = buildCardCopy({
      title: 'Software Engineer Intern',
      details:
        'Join OrcaSlicer to ship slicing tools. Related Posts Summer Camp 2024 How we hire Intern blogs Apply tips',
    })
    expect(related.summary).toMatch(/OrcaSlicer|slicing tools/i)
    expect(related.summary).not.toMatch(/Related Posts|Summer Camp/i)

    // Live Manulife fragment from Round 36 QA.
    const mid = buildCardCopy({
      title: 'Data Scientist',
      details: ', Python, Java) experience preferred. Build risk models for Manulife in Singapore.',
    })
    expect(mid.summary).toMatch(/Build risk models|Manulife/i)
    expect(mid.summary).not.toMatch(/Python,\s*Java\)|^,\s*Python/i)

    const echo = buildCardCopy({
      title: 'Software Engineer',
      details: 'Software Engineer',
    })
    expect(echo.summary).toMatch(/Open role|see the listing/i)

    // Grab / SUSE title-echo cards.
    const grabEcho = buildCardCopy({
      title: 'Data Scientist',
      details: 'Data Scientist',
    })
    expect(grabEcho.summary).toMatch(/Open role|see the listing/i)

    const suse = buildCardCopy({
      title: 'Software Engineer Intern',
      details: 'Software Engineer Intern',
    })
    expect(suse.summary).toMatch(/Open role|see the listing/i)

    const welcome = buildCardCopy({
      title: 'Game Programmer Intern',
      details: 'Welcome back. Sign in to continue to HoYoverse careers.',
    })
    expect(welcome.summary).toMatch(/Open role|see the listing/i)
    expect(welcome.summary).not.toMatch(/Welcome back/i)

    const jsonLd = buildCardCopy({
      title: 'Software Engineer',
      details:
        'Welcome back<script type="application/ld+json">{"@type":"JobPosting","title":"Software Engineer","description":"Build low-latency trading tools with Razer in Singapore."}</script>',
    })
    expect(jsonLd.summary).toMatch(/Build low-latency|Razer/i)
    expect(jsonLd.summary).not.toMatch(/Welcome back|Open role/i)

    // PartnerRe / TELUS / Advanced Energy: og + first <p> before neutral placeholder.
    const ogCard = buildCardCopy({
      title: 'Pricing Actuary',
      details:
        '<meta property="og:description" content="Partner with underwriters on treaty pricing for PartnerRe in Singapore." /><p>Welcome back</p>',
    })
    expect(ogCard.summary).toMatch(/Partner with underwriters|PartnerRe/i)
    expect(ogCard.summary).not.toMatch(/Open role|Welcome back/i)

    const pCard = buildCardCopy({
      title: 'Online Data Analyst',
      details:
        '<html><body><p>Welcome back</p><p>Review online content quality for TELUS Digital AI Data Solutions in Singapore.</p></body></html>',
    })
    expect(pCard.summary).toMatch(/Review online content|TELUS/i)
    expect(pCard.summary).not.toMatch(/Open role|Welcome back/i)

    // Live privacy leaks: Derrick Lee (Accredify) and Qashrina (HCLTech).
    const privacy = buildCardCopy({
      title: 'Security Engineer',
      details:
        'Security Engineer Derrick Lee Accredify is hiring security engineers in Singapore. Recruiter: Derrick Lee. Qashrina posted this role for HCLTech partners.',
    })
    expect(privacy.summary).toMatch(/Accredify|security engineers|HCLTech/i)
    expect(privacy.summary).not.toMatch(/Derrick Lee|Qashrina/i)
    expect(privacy.full).not.toMatch(/Derrick Lee|Qashrina/i)

    const boilerplate = buildCardCopy({
      title: 'Actuarial Analyst',
      details: 'See responsibilities, qualifications, and similar roles on the careers site.',
    })
    expect(boilerplate.summary).toMatch(/Open role|see the listing/i)
  })

  it('dedupes MyCareersFuture SERP titles that share the same normalised title', () => {
    const title =
      'Full Stack Software Engineer (Multiple vacancies, Islandwide locations) Engineering Jobs Singapore | My Careers Future Singapore'
    const kept = dedupeMatchCards([
      { title, company: 'My Careers Future Singapore', url: 'https://www.mycareersfuture.gov.sg/' },
      { title, company: 'MyCareersFuture', url: 'https://www.mycareersfuture.gov.sg/home' },
      {
        title: 'Software Engineer',
        company: 'Grab',
        url: 'https://jobs.lever.co/grab/swe-1',
      },
    ])
    expect(kept).toHaveLength(2)
    expect(kept.some((item) => /grab/i.test(item.company))).toBe(true)
  })

  it('keeps distinct Software Engineer cards when the employer is unknown', () => {
    const kept = dedupeMatchCards([
      {
        title: 'Software Engineer',
        company: 'See listing',
        url: 'https://www.mycareersfuture.gov.sg/job/a',
      },
      {
        title: 'Software Engineer',
        company: '',
        url: 'https://www.mycareersfuture.gov.sg/job/b',
      },
      {
        title: 'Software Engineer',
        company: 'Grab',
        url: 'https://jobs.lever.co/grab/1',
      },
      {
        title: 'Software Engineer',
        company: 'Grab',
        url: 'https://jobs.lever.co/grab/2',
      },
    ])
    expect(kept).toHaveLength(3)
  })

  it('dedupes repeated qualification headings and strips related-job pay dumps', () => {
    const infineon = buildCardCopy({
      title: 'Software Intern',
      details:
        'Qualifications And Skills To Help You Succeed. Build test software for automotive chips. Qualifications And Skills To Help You Succeed. You will write Python tests.',
    })
    expect(infineon.full.match(/Qualifications And Skills To Help You Succeed/gi)?.length || 0).toBe(1)

    const ncs = buildCardCopy({
      title: 'Marketing Intern',
      details:
        'Support campaign reporting for the NCS marketing team. Related jobs Marketing Specialist Singapore $5K (Employer provided) Sales Executive Singapore $4K (Employer provided)',
    })
    expect(ncs.full).toMatch(/campaign reporting/i)
    expect(ncs.full).not.toMatch(/Employer provided|Marketing Specialist Singapore \$5K/i)

    const seek = buildCardCopy({
      title: 'Marketing Intern',
      details:
        'Own weekly campaign reports for school outreach. SEEK & 30d+ EAGLESVIEW MARKETING GROUP PTE. LTD.',
    })
    expect(seek.full).toMatch(/campaign reports/i)
    expect(seek.full).not.toMatch(/SEEK|EAGLESVIEW|PTE/i)

    const vertis = buildCardCopy({
      title: 'Design Intern',
      details:
        'Everything starts with people We design with care. Everything starts with people We design with care. Ship weekly prototypes.',
    })
    expect(vertis.full.match(/starts with people/gi)?.length || 0).toBeLessThan(2)
  })
})
