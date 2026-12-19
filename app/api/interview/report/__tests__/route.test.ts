import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRequireClerkUserId, mockGenerateGeminiOnly, mockCallOpenRouter } = vi.hoisted(() => ({
  mockRequireClerkUserId: vi.fn(),
  mockGenerateGeminiOnly: vi.fn(),
  mockCallOpenRouter: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
  createSupabaseServerClient: vi.fn(),
}))

vi.mock('@/lib/ai/gemini', () => ({
  generateGeminiOnly: mockGenerateGeminiOnly,
}))

vi.mock('@/lib/ai/openrouter', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/openrouter')>('@/lib/ai/openrouter')
  return {
    ...actual,
    callOpenRouter: mockCallOpenRouter,
  }
})

import { POST } from '../route'

const report = {
  summary: 'You gave a clear project example.',
  topicsDiscussed: ['Projects'],
  strengths: ['Specific story'],
  gaps: ['No metrics'],
  improvements: ['Add a result with numbers'],
  overallScore: 74,
}

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/interview/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/interview/report', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireClerkUserId.mockResolvedValue('user_test')
    delete process.env.OPENROUTER_API_KEY
  })

  it('returns a real coaching report for a text transcript without a voice session', async () => {
    mockGenerateGeminiOnly.mockResolvedValue({
      text: JSON.stringify(report),
      model: 'gemini-2.5-flash',
    })

    const response = await POST(
      makeRequest({
        jobTitle: 'Marketing Intern',
        company: 'NCS',
        language: 'en',
        transcript: [
          { role: 'interviewer', text: 'Tell me about a campaign.' },
          { role: 'candidate', text: 'I helped with a school fundraiser.' },
        ],
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.fallback).toBe(false)
    expect(payload.report.summary).toMatch(/project example/i)
    expect(payload.report.overallScore).toBe(74)
  })

  it('labels a generic fallback when every provider fails', async () => {
    mockGenerateGeminiOnly.mockRejectedValue(new Error('Gemini timed out'))
    process.env.OPENROUTER_API_KEY = 'test-key'
    mockCallOpenRouter.mockRejectedValue(new Error('OpenRouter timed out'))

    const response = await POST(
      makeRequest({
        jobTitle: 'Marketing Intern',
        transcript: [{ role: 'user', text: 'Hello' }],
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.fallback).toBe(true)
    expect(payload.report.summary).toMatch(/starter coaching notes|ended before enough/i)
  })
})
