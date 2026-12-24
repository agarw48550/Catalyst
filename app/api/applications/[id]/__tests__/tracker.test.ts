import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockEq, mockUpdate, mockSelect, mockMaybeSingle, mockRequire } = vi.hoisted(() => {
  const mockMaybeSingle = vi.fn()
  const mockEq = vi.fn()
  const mockSelect = vi.fn()
  const mockUpdate = vi.fn()
  const chain = {
    eq: mockEq,
    select: mockSelect,
    maybeSingle: mockMaybeSingle,
  }
  mockEq.mockReturnValue(chain)
  mockSelect.mockReturnValue(chain)
  mockUpdate.mockReturnValue(chain)
  return {
    mockEq,
    mockUpdate,
    mockSelect,
    mockMaybeSingle,
    mockRequire: vi.fn().mockResolvedValue('user_owner'),
  }
})

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequire,
  createSupabaseServerClient: vi.fn(async () => ({
    from: () => ({
      update: mockUpdate,
      select: mockSelect,
    }),
  })),
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 59, resetAt: Date.now() }),
  rateLimitHeaders: () => ({}),
}))

import { PATCH } from '../route'

describe('PATCH /api/applications/[id] tracker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequire.mockResolvedValue('user_owner')
    mockEq.mockReturnValue({
      eq: mockEq,
      select: mockSelect,
      maybeSingle: mockMaybeSingle,
    })
    mockSelect.mockReturnValue({
      eq: mockEq,
      maybeSingle: mockMaybeSingle,
    })
    mockUpdate.mockReturnValue({
      eq: mockEq,
      select: mockSelect,
      maybeSingle: mockMaybeSingle,
    })
  })

  it('sets Applied and suggests a 7-day follow-up when none exists', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { follow_up_at: null }, error: null })
      .mockResolvedValueOnce({
        data: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          user_id: 'user_owner',
          tracker_status: 'applied',
          follow_up_at: '2026-12-31T12:00:00.000Z',
        },
        error: null,
      })

    const response = await PATCH(
      new Request('http://localhost/api/applications/550e8400-e29b-41d4-a716-446655440000', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackerStatus: 'applied', suggestFollowUp: true }),
      }),
      { params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }) },
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.application.tracker_status).toBe('applied')
    expect(body.application.follow_up_at).toBeTruthy()
    expect(mockUpdate).toHaveBeenCalled()
  })

  it('returns 404 when the row is not owned by the caller', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null })

    const response = await PATCH(
      new Request('http://localhost/api/applications/550e8400-e29b-41d4-a716-446655440000', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackerStatus: 'saved' }),
      }),
      { params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }) },
    )
    expect(response.status).toBe(404)
  })

  it('rejects unauthenticated callers', async () => {
    mockRequire.mockRejectedValueOnce(new Error('Unauthorized'))
    const response = await PATCH(
      new Request('http://localhost/api/applications/550e8400-e29b-41d4-a716-446655440000', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackerStatus: 'applied' }),
      }),
      { params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }) },
    )
    expect(response.status).toBeGreaterThanOrEqual(400)
  })

  it('returns 400 for malformed JSON', async () => {
    const response = await PATCH(
      new Request('http://localhost/api/applications/550e8400-e29b-41d4-a716-446655440000', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-json',
      }),
      { params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }) },
    )
    expect(response.status).toBe(400)
  })
})
