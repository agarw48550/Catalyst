import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRequireClerkUserId, mockGetLatest } = vi.hoisted(() => ({
  mockRequireClerkUserId: vi.fn(),
  mockGetLatest: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
  createSupabaseServerClient: vi.fn(),
}))

vi.mock('@/lib/resume/ai-jobs', () => ({
  getLatestCompleteTailorJobForApplication: mockGetLatest,
}))

import { GET } from '@/app/api/resume/tailor/latest/route'

describe('GET /api/resume/tailor/latest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireClerkUserId.mockResolvedValue('user_1')
  })

  it('returns 204 when no completed job exists', async () => {
    mockGetLatest.mockResolvedValue(null)
    const response = await GET(
      new Request(
        'http://localhost/api/resume/tailor/latest?applicationId=11111111-1111-1111-1111-111111111111',
      ),
    )
    expect(response.status).toBe(204)
  })

  it('returns the latest completed tailor result', async () => {
    mockGetLatest.mockResolvedValue({
      id: '22222222-2222-2222-2222-222222222222',
      status: 'complete',
      model: 'openrouter/nvidia/nemotron-3.5-super-vl:free',
      result: { tailoredResume: 'Tailored', atsScore: 80, offTopic: false },
      input: { resumeText: 'Original resume' },
    })

    const response = await GET(
      new Request(
        'http://localhost/api/resume/tailor/latest?applicationId=11111111-1111-1111-1111-111111111111',
      ),
    )
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.jobId).toBe('22222222-2222-2222-2222-222222222222')
    expect(payload.result.tailoredResume).toBe('Tailored')
    expect(payload.sourceResumeText).toBe('Original resume')
  })
})
