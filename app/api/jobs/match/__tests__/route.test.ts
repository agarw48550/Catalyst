import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockConfig, mockCallOpenRouter, mockGatherJobCandidates, mockRequireClerkUserId, mockClerkClient } = vi.hoisted(() => ({
  mockConfig: {
    optional: {
      openrouter: {
        apiKey: 'test-key',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'nvidia/nemotron-3.5-super-vl:free',
        lightningModel: 'nvidia/nemotron-3.5-lightning:free',
      },
    },
    app: { url: 'http://localhost:3000' },
  },
  mockCallOpenRouter: vi.fn(),
  mockGatherJobCandidates: vi.fn(),
  mockRequireClerkUserId: vi.fn(),
  mockClerkClient: vi.fn(),
}))

vi.mock('@/config', () => ({ config: mockConfig }))

vi.mock('@/lib/ai/openrouter', () => ({
  callOpenRouter: mockCallOpenRouter,
  cleanAIResponse: (text: string) => text.replace(/```json|```/g, '').trim(),
  JOBS_LIGHTNING_MODEL: 'nvidia/nemotron-3.5-lightning:free',
}))

vi.mock('@/lib/jobs/aggregate', () => ({
  gatherJobCandidates: mockGatherJobCandidates,
  capGlassdoorCandidates: <T,>(items: T[]) => items,
}))

vi.mock('@/lib/jobs/url-validate', () => ({
  validateListingUrls: async <T extends { url: string }>(items: T[]) =>
    items.map((item) => ({ ...item, linkUnverified: false })),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
}))

vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: mockClerkClient,
}))

import { POST } from '../route'

const sampleCandidates = [
  {
    title: 'Design Intern',
    company: 'Acme Labs',
    location: 'Mumbai',
    description: 'Work on product UI with Figma.',
    url: 'https://example.com/jobs/design-intern',
    jobType: 'internship',
    source: 'web',
  },
]

const validPoll = {
  kind: 'internship' as const,
  field: 'design',
  location: 'Mumbai',
  workplace: 'any' as const,
  experience: 'any' as const,
  skills: '',
  startTiming: 'flexible' as const,
  language: 'en' as const,
}

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/jobs/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/jobs/match', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConfig.optional.openrouter.apiKey = 'test-key'
    delete process.env.OPENROUTER_API_KEY
    mockRequireClerkUserId.mockResolvedValue('user_test')
    mockClerkClient.mockResolvedValue({
      users: {
        getUser: vi.fn().mockResolvedValue({ publicMetadata: { age: 18 } }),
      },
    })
    mockGatherJobCandidates.mockResolvedValue(sampleCandidates)
  })

  it('returns AI-ranked matches when OpenRouter succeeds', async () => {
    mockCallOpenRouter.mockResolvedValue({
      text: JSON.stringify({
        matches: [
          {
            url: 'https://example.com/jobs/design-intern',
            title: 'Design Intern',
            company: 'Acme Labs',
            location: 'Mumbai',
            jobType: 'internship',
            source: 'web',
            details: 'UI work',
            whySuggested: 'Matches your design interest.',
            steps: ['Open the link', 'Apply online'],
          },
        ],
      }),
      model: 'openrouter/nvidia/nemotron-3.5-lightning:free',
    })

    const response = await POST(makeRequest(validPoll))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matches).toHaveLength(1)
    expect(payload.matches[0].whySuggested).toContain('design')
    expect(payload.model).toContain('openrouter')
  })

  it('falls back to candidate listings when OpenRouter fails', async () => {
    mockCallOpenRouter.mockRejectedValue(new Error('OpenRouter error (502): upstream'))

    const response = await POST(makeRequest(validPoll))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matches).toHaveLength(1)
    expect(payload.matches[0]).toMatchObject({
      url: sampleCandidates[0].url,
      title: sampleCandidates[0].title,
      company: sampleCandidates[0].company,
      details: sampleCandidates[0].description,
    })
    expect(payload.matches[0].steps).toEqual(expect.arrayContaining(['Open the listing link.']))
    expect(payload.model).toBeUndefined()
  })

  it('falls back when OpenRouter returns invalid JSON', async () => {
    mockCallOpenRouter.mockResolvedValue({ text: 'not json at all', model: 'openrouter/test' })

    const response = await POST(makeRequest(validPoll))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matches[0].title).toBe('Design Intern')
  })

  it('falls back when the OpenRouter API key is missing', async () => {
    mockConfig.optional.openrouter.apiKey = ''
    delete process.env.OPENROUTER_API_KEY

    const response = await POST(makeRequest(validPoll))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matches).toHaveLength(1)
    expect(mockCallOpenRouter).not.toHaveBeenCalled()
  })

  it('strips markdown and drops senior roles for under-18 internship fallbacks', async () => {
    mockConfig.optional.openrouter.apiKey = ''
    delete process.env.OPENROUTER_API_KEY
    mockClerkClient.mockResolvedValue({
      users: {
        getUser: vi.fn().mockResolvedValue({ publicMetadata: { age: 16 } }),
      },
    })
    mockGatherJobCandidates.mockResolvedValue([
      {
        title: '## Senior Data Analyst',
        company: 'Acme',
        location: 'Mumbai',
        description: '### Requires 6+ years',
        url: 'https://example.com/jobs/senior',
        jobType: 'internship',
        source: 'web',
      },
      {
        title: 'Design Intern',
        company: 'Paperfold',
        location: 'Mumbai',
        description: '## Join the team',
        url: 'https://example.com/jobs/intern',
        jobType: 'internship',
        source: 'web',
      },
    ])

    const response = await POST(makeRequest({ ...validPoll, kind: 'internship', experience: 'entry' }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matches).toHaveLength(1)
    expect(payload.matches[0].title).toBe('Design Intern')
    expect(payload.matches[0].details).toBe('Join the team')
  })
})