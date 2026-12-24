import { describe, expect, it } from 'vitest'
import { listingKindFitsPoll } from '@/lib/jobs/aggregate'

describe('internship kind filter', () => {
  it('keeps real internships and drops full-time roles', () => {
    const poll = {
      kind: 'internship' as const,
      field: 'software engineering',
      location: 'Bengaluru',
      workplace: 'any' as const,
      skills: '',
      language: 'en' as const,
    }
    expect(
      listingKindFitsPoll(
        {
          title: 'Software Development Intern',
          company: 'Acme',
          location: 'Bengaluru',
          description: 'Six month internship.',
          url: 'https://internshala.com/internship/detail/software-1',
          jobType: 'internship',
          source: 'web',
        },
        poll,
      ),
    ).toBe(true)
    expect(
      listingKindFitsPoll(
        {
          title: 'Software Engineer',
          company: 'Acme',
          location: 'Bengaluru',
          description: 'Full-time software engineer role.',
          url: 'https://jobs.lever.co/acme/swe-1',
          jobType: 'full_time',
          source: 'web',
        },
        poll,
      ),
    ).toBe(false)
  })
})
