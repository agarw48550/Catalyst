import { describe, expect, it } from 'vitest'
import { extractWhyFacts, fallbackWhySuggested } from '../match-copy'

const poll = {
  kind: 'job' as const,
  field: 'data analyst',
  location: 'Remote',
  workplace: 'remote' as const,
  experience: 'entry' as const,
  skills: 'SQL, Excel',
  startTiming: 'flexible' as const,
  language: 'en' as const,
}

describe('fallbackWhySuggested', () => {
  it('names concrete matched facts instead of a generic line only', () => {
    const facts = extractWhyFacts(poll, {
      title: 'Remote Data Analyst',
      description: 'Fully remote role using SQL and Excel. Pay $25 an hour. 3-month internship.',
      location: 'Remote',
      verifiedRemote: true,
    })
    expect(facts.verifiedRemote).toBe(true)
    expect(facts.matchedSkill).toMatch(/SQL|Excel/i)
    expect(facts.salary).toMatch(/\$25/)
    expect(facts.duration).toMatch(/3-month/i)

    const why = fallbackWhySuggested(poll, facts)
    expect(why).toMatch(/data analyst/i)
    expect(why).toMatch(/remote work is verified/i)
    expect(why).not.toBe('This listing fits your search for data analyst in Remote.')
  })
})
