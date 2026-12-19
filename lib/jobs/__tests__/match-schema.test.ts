import { describe, expect, it } from 'vitest'
import { keepKnownMatches, normalizeUrl } from '../match-schema'

describe('job match filtering', () => {
  it('drops model URLs that were not gathered', () => {
    const allowed = new Set([normalizeUrl('https://example.com/jobs/1')])
    const kept = keepKnownMatches(
      [
        {
          url: 'https://example.com/jobs/1',
          title: 'Intern',
          company: 'Paperfold',
          location: 'Remote',
          jobType: 'internship',
          source: 'web',
          details: 'Design work',
          whySuggested: 'Fits the poll',
          steps: ['Apply'],
        },
        {
          url: 'https://evil.example/fake',
          title: 'Fake',
          company: 'Nope',
          location: '',
          jobType: '',
          source: '',
          details: '',
          whySuggested: 'Invented',
          steps: ['Nope'],
        },
      ],
      allowed,
    )
    expect(kept).toHaveLength(1)
    expect(kept[0].url).toContain('example.com/jobs/1')
  })
})
