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
  it('pairs one listing detail with one profile detail', () => {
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
      salary: facts.salary,
    })
    expect(why).toMatch(/It mentions (?:SQL|Excel)/i)
    expect(why).toMatch(/you want to use (?:SQL|Excel)/i)
    expect(why).not.toMatch(/youth-friendly/i)
    expect(why.split(/[.!?]/).filter(Boolean)).toHaveLength(1)
    expect(why).not.toBe('This listing fits your search for data analyst in Remote.')

    expect(
      extractWhyFacts(remotePoll, {
        title: 'Analyst',
        description: 'See also other roles paying $5. Fully remote SQL work.',
        verifiedRemote: true,
      }).salary
    ).toBeNull()
  })

  it('never writes in Remote for a Singapore search, and omits bare location-only why lines', () => {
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
      // Even if a caller wrongly sets verifiedRemote, do not invent a remote reason.
      verifiedRemote: true,
      verifiedLocation: 'Singapore',
    })
    expect(why).toMatch(/matches your search for graphic design/i)
    expect(why).not.toMatch(/in Remote/i)
    expect(why).not.toMatch(/remote work is verified/i)
  })

  it('pairs location with a real profile reason for youth internships', () => {
    const why = fallbackWhySuggested(
      { ...singaporePoll, field: 'software engineering', kind: 'internship' },
      {
        title: 'Centre for Strategic Infocomm Technologies (IT Applications) at IT Applications',
        company: 'IT Applications',
        interests: 'software engineering',
        age: 16,
        verifiedLocation: 'Singapore',
      }
    )
    expect(why).toMatch(/IT Applications|internship|student-friendly|listed in Singapore/i)
    expect(why).not.toMatch(/Centre for Strategic Infocomm Technologies/)
    expect(why).not.toMatch(/youth-friendly internship/)
  })

  it('never returns a circular field tautology for adults', () => {
    const why = fallbackWhySuggested(
      { ...singaporePoll, field: 'software engineering', kind: 'job', skills: '' },
      {
        title: 'Analyst',
        company: 'Acme',
        age: 23,
        verifiedLocation: 'Singapore',
      },
    )
    expect(why).not.toMatch(/lines up with software engineering.*exploring software engineering/i)
    expect(why === '' || /listed in Singapore|internship|early-career/i.test(why)).toBe(true)
  })

  it('prefers a concrete skill overlap over field echo', () => {
    const why = fallbackWhySuggested(
      { ...singaporePoll, field: 'software engineering', skills: 'Python, React' },
      {
        title: 'Backend Engineer',
        matchedSkill: 'Python',
        age: 22,
      },
    )
    expect(why).toMatch(/Python/i)
    expect(why).not.toMatch(/exploring software engineering/i)
  })
})

describe('formatDurationPhrase', () => {
  it('turns 3-month into 3 months', () => {
    expect(formatDurationPhrase('3-month')).toBe('3 months')
    expect(formatDurationPhrase('3 month')).toBe('3 months')
    expect(formatDurationPhrase('1 month')).toBe('1 month')
  })
})
