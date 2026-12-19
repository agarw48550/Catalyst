import { describe, expect, it } from 'vitest'
import { extractWhyFacts, fallbackWhySuggested, formatDurationPhrase } from '../match-copy'

const remotePoll = {
  kind: 'job' as const,
  field: 'data analyst',
  location: 'Remote',
  workplace: 'remote' as const,
  experience: 'entry' as const,
  skills: 'SQL, Excel',
  startTiming: 'flexible' as const,
  language: 'en' as const,
}

const singaporePoll = {
  ...remotePoll,
  field: 'graphic design',
  location: 'Singapore',
  workplace: 'any' as const,
  skills: '',
}

describe('fallbackWhySuggested', () => {
  it('names concrete matched facts instead of a generic line only', () => {
    const facts = extractWhyFacts(
      remotePoll,
      {
        title: 'Remote Data Analyst',
        description: 'Fully remote role using SQL and Excel. Pay $25 an hour. 3-month internship.',
        location: 'Remote',
        verifiedRemote: true,
        salary: '$25 an hour',
      },
      { age: 16, interests: 'data analyst' }
    )
    expect(facts.verifiedRemote).toBe(true)
    expect(facts.matchedSkill).toMatch(/SQL|Excel/i)
    expect(facts.salary).toMatch(/\$25/)
    expect(facts.duration).toBe('3 months')

    const why = fallbackWhySuggested(remotePoll, {
      ...facts,
      // Unstructured $5 noise must never be cited without structured salary.
      salary: facts.salary,
    })
    expect(why).toMatch(/data analyst/i)
    expect(why).toMatch(/remote work is verified/i)
    expect(why).toMatch(/about 3 months/i)
    expect(why).not.toBe('This listing fits your search for data analyst in Remote.')

    expect(
      extractWhyFacts(remotePoll, {
        title: 'Analyst',
        description: 'See also other roles paying $5. Fully remote SQL work.',
        verifiedRemote: true,
      }).salary
    ).toBeNull()
  })

  it('never writes in Remote for a Singapore search, and keeps the verified city', () => {
    const facts = extractWhyFacts(singaporePoll, {
      title: 'Graphic Design Intern',
      description: 'Design campaign assets in our Singapore studio.',
      location: 'Singapore',
      verifiedRemote: false,
    })
    expect(facts.verifiedLocation).toBe('Singapore')
    expect(facts.verifiedRemote).toBe(false)

    const why = fallbackWhySuggested(singaporePoll, {
      ...facts,
      // Even if a caller wrongly sets verifiedRemote, location must stay Singapore.
      verifiedRemote: true,
      verifiedLocation: 'Singapore',
    })
    expect(why).toMatch(/in Singapore/i)
    expect(why).not.toMatch(/in Remote/i)
    expect(why).not.toMatch(/remote work is verified/i)
  })
})

describe('formatDurationPhrase', () => {
  it('turns 3-month into 3 months', () => {
    expect(formatDurationPhrase('3-month')).toBe('3 months')
    expect(formatDurationPhrase('3 month')).toBe('3 months')
    expect(formatDurationPhrase('1 month')).toBe('1 month')
  })
})
