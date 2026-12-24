import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireClerkUserId,
  mockCreateSupabaseServerClient,
  mockCreateGeminiLiveEphemeralToken,
  mockConfig,
} = vi.hoisted(() => ({
  mockRequireClerkUserId: vi.fn(),
  mockCreateSupabaseServerClient: vi.fn(),
  mockCreateGeminiLiveEphemeralToken: vi.fn(),
  mockConfig: {
    features: { voiceInterview: true },
    gemini: { apiKey: 'server-secret-key', liveModel: 'gemini-live-2.5-flash-preview' },
  },
}))

vi.mock('@/config', () => ({ config: mockConfig }))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
  createSupabaseServerClient: mockCreateSupabaseServerClient,
}))

vi.mock('@/lib/ai/gemini-ephemeral-token', () => ({
  createGeminiLiveEphemeralToken: mockCreateGeminiLiveEphemeralToken,
  GEMINI_LIVE_CONSTRAINED_WEBSOCKET_URL:
    'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained',
}))


import { POST } from '../route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/interview/voice-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/interview/voice-session', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConfig.features.voiceInterview = true
    mockConfig.gemini.apiKey = 'server-secret-key'
    mockRequireClerkUserId.mockResolvedValue('user_test')
    mockCreateGeminiLiveEphemeralToken.mockResolvedValue({ name: 'auth_tokens/ephemeral-1' })
    mockCreateSupabaseServerClient.mockResolvedValue({
      from: (table: string) => {
        if (table === 'job_applications') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: '11111111-1111-4111-8111-111111111111',
                      job_title: 'Intern',
                      company: 'Acme',
                      job_description: 'Help build the product.',
                      resume_text: 'Built school projects with React.',
                      language: 'en',
                      company_research: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({ data: { id: 'sess-1' }, error: null }),
            }),
          }),
        }
      },
    })
  })

  it('returns an ephemeral authToken and never leaks GEMINI_API_KEY', async () => {
    const response = await POST(
      makeRequest({
        applicationId: '11111111-1111-4111-8111-111111111111',
        difficulty: 'normal',
        language: 'en',
        pace: 'normal',
      })
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.authToken).toBe('auth_tokens/ephemeral-1')
    expect(payload.apiKey).toBeUndefined()
    expect(typeof payload.voiceName).toBe('string')
    expect(payload.voiceName.length).toBeGreaterThan(0)
    expect(JSON.stringify(payload)).not.toContain('server-secret-key')
    expect(mockCreateGeminiLiveEphemeralToken).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'server-secret-key' })
    )
  })

  it('returns DATA_UNAVAILABLE when Supabase env is missing', async () => {
    mockCreateSupabaseServerClient.mockRejectedValue(new Error('Missing Supabase environment variables'))

    const response = await POST(
      makeRequest({
        applicationId: '11111111-1111-4111-8111-111111111111',
        difficulty: 'normal',
        language: 'en',
        pace: 'normal',
      })
    )
    const payload = await response.json()

    expect(response.status).toBe(503)
    expect(payload.errorCode).toBe('DATA_UNAVAILABLE')
  })
})
