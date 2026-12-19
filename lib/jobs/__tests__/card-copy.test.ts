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
})
