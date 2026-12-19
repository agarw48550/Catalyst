import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireClerkUserId,
  mockCreateSupabaseServerClient,
  mockCallOpenRouter,
  mockGenerateWithFallback,
} = vi.hoisted(() => ({
  mockRequireClerkUserId: vi.fn(),
  mockCreateSupabaseServerClient: vi.fn(),
  mockCallOpenRouter: vi.fn(),
  mockGenerateWithFallback: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
  createSupabaseServerClient: mockCreateSupabaseServerClient,
}))

vi.mock('@/lib/ai/openrouter', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/openrouter')>('@/lib/ai/openrouter')
  return {
    ...actual,
    callOpenRouter: mockCallOpenRouter,
    JOBS_LIGHTNING_MODEL: 'nvidia/nemotron-3.5-lightning:free',
  }
})

vi.mock('@/lib/ai/gemini', () => ({
  generateWithFallback: mockGenerateWithFallback,
}))

import { POST } from '../route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/interview/text-turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/interview/text-turn', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.OPENROUTER_API_KEY = 'test-key'
    mockRequireClerkUserId.mockResolvedValue('user_1')
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                job_title: 'Design Intern',
                company: 'Acme',
                job_description: 'Design product screens.',
                resume_text: 'Built Figma prototypes for a student club.',
                language: 'en',
              },
              error: null,
            }),
          }),
        }),
      }),
    })
  })

  it('returns a prose reply from a mocked OpenRouter turn', async () => {
    mockCallOpenRouter.mockResolvedValue({
      text: '<think>plan</think>\nHello — tell me about a design project you led.',
      model: 'openrouter/nvidia/nemotron-3.5-lightning:free',
    })

    const response = await POST(
      makeRequest({
        applicationId: 'app-1',
        message: 'Please start the interview.',
        history: [],
        language: 'en',
      })
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.reply).toMatch(/design project/i)
    expect(payload.reply).not.toMatch(/<think>/)
  })

  it('does not JSON-slice interview prose that mentions braces', async () => {
    mockCallOpenRouter.mockResolvedValue({
      text: 'Nice. How did you use {Figma} components on that project?',
      model: 'openrouter/test',
    })

    const response = await POST(
      makeRequest({
        applicationId: 'app-1',
        message: 'I led a campus app redesign.',
        history: [{ role: 'interviewer', text: 'Tell me about yourself.' }],
        language: 'en',
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.reply).toContain('{Figma}')
  })

  it('returns TEXT_INTERVIEW_FAILED when the provider reply is empty', async () => {
    mockCallOpenRouter.mockResolvedValue({ text: '   ', model: 'openrouter/test' })
    mockGenerateWithFallback.mockResolvedValue({ text: '', model: 'gemma', fallbackUsed: false, keyUsed: 'primary' })

    const response = await POST(
      makeRequest({
        applicationId: 'app-1',
        message: 'Please start the interview.',
        history: [],
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(502)
    expect(payload.errorCode).toBe('TEXT_INTERVIEW_FAILED')
  })
})
