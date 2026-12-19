import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/search/tavily', () => ({
  searchTavily: vi.fn(async () => [
    { title: 'Intern', url: 'https://example.com/jobs/1', content: 'Design internship' },
    { title: 'Intern copy', url: 'https://example.com/jobs/1/', content: 'Duplicate' },
  ]),
}))

vi.mock('@/lib/search/duckduckgo', () => ({
  searchDuckDuckGo: vi.fn(async () => []),
}))

vi.mock('../search', () => ({
  searchLiveJobs: vi.fn(async () => ({
    jobs: [
      {
        title: 'Intern',
        company: 'Paperfold',
        location: 'Remote',
        description: 'Design work',
        url: 'https://example.com/jobs/1',
        jobType: 'internship',
        source: 'jobicy',
      },
    ],
  })),
}))

import { gatherJobCandidates } from '../aggregate'

describe('gatherJobCandidates', () => {
  it('dedupes listings by URL across boards and web search', async () => {
    const candidates = await gatherJobCandidates({
      kind: 'internship',
      field: 'product design',
      location: 'Remote',
      workplace: 'any',
      experience: 'entry',
      skills: '',
      startTiming: 'flexible',
      language: 'en',
    })
    expect(candidates).toHaveLength(1)
    expect(candidates[0].url).toContain('example.com/jobs/1')
  })
})
