import { describe, expect, it, vi } from 'vitest'

const { mockSearchTavily, mockSearchLiveJobs } = vi.hoisted(() => ({
  mockSearchTavily: vi.fn(),
  mockSearchLiveJobs: vi.fn(),
}))

vi.mock('@/lib/search/tavily', () => ({
  searchTavily: mockSearchTavily,
}))

vi.mock('@/lib/search/duckduckgo', () => ({
  searchDuckDuckGo: vi.fn(async () => []),
}))

vi.mock('../search', () => ({
  searchLiveJobs: mockSearchLiveJobs,
}))

import { gatherJobCandidates } from '../aggregate'

describe('gatherJobCandidates', () => {
  it('dedupes listings by URL across boards and web search', async () => {
    mockSearchLiveJobs.mockResolvedValue({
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
    })
    mockSearchTavily.mockResolvedValue([
      { title: 'Intern', url: 'https://example.com/jobs/1', content: 'Design internship' },
      { title: 'Intern copy', url: 'https://example.com/jobs/1/', content: 'Duplicate' },
    ])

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

  it('strips markdown and drops senior web results for under-18 internship searches', async () => {
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockResolvedValue([
      {
        title: '## Senior Data Analyst',
        url: 'https://jobs.example.com/senior-analyst',
        content: '### Requires 6+ years\n\nLead the analytics team',
      },
      {
        title: 'Top 10 internships guide',
        url: 'https://blog.example.com/guides/internships',
        content: 'A roundup of roles',
      },
      {
        title: 'Product Design Intern',
        url: 'https://jobs.example.com/design-intern',
        content: '## About the role\n\nWork with designers.',
      },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'internship',
        field: 'data',
        location: 'India',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { age: 16 }
    )

    expect(candidates).toHaveLength(1)
    expect(candidates[0].title).toBe('Product Design Intern')
    expect(candidates[0].description).not.toMatch(/#/)
  })

  it('blocks Facebook and Barristery-style non-listings', async () => {
    mockSearchLiveJobs.mockResolvedValue({ jobs: [] })
    mockSearchTavily.mockResolvedValue([
      {
        title: 'Oladapo Olawale on Facebook: "REMOTE RECRUITMENT DATA ANALYST…"',
        url: 'https://www.facebook.com/groups/1/posts/2',
        content: 'Email teen@gmail.com',
      },
      {
        title: 'Analyst Job 2026 - Apply Online',
        url: 'https://barristery.in/jobs/analyst-2026',
        content: 'Apply Online',
      },
      {
        title: 'Product Design Intern',
        url: 'https://jobs.example.com/design-intern',
        content: 'Join our product team',
      },
    ])

    const candidates = await gatherJobCandidates(
      {
        kind: 'internship',
        field: 'design',
        location: 'India',
        workplace: 'any',
        experience: 'entry',
        skills: '',
        startTiming: 'flexible',
        language: 'en',
      },
      { age: 16 }
    )

    expect(candidates).toHaveLength(1)
    expect(candidates[0].url).toContain('jobs.example.com')
  })
})
