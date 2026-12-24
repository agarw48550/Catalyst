import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRequire, mockFrom } = vi.hoisted(() => ({
  mockRequire: vi.fn().mockResolvedValue('user_test'),
  mockFrom: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequire,
  createSupabaseServerClient: vi.fn(async () => ({ from: mockFrom })),
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 29, resetAt: Date.now() }),
  rateLimitHeaders: () => ({}),
}))

import { GET, PATCH } from '../route'

function thenableChain(result: { data?: unknown; error?: unknown }) {
  const api: Record<string, unknown> = {}
  const self = () => api
  api.select = vi.fn(self)
  api.eq = vi.fn(self)
  api.maybeSingle = vi.fn(async () => result)
  api.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject)
  return api
}

describe('/api/onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequire.mockResolvedValue('user_test')
  })

  it('returns not-done when no onboarding row exists', async () => {
    mockFrom.mockReturnValueOnce(thenableChain({ data: null, error: null }))
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.onboarding.done).toBe(false)
  })

  it('completes the happy path goal save', async () => {
    const row = {
      goal: 'reach_out',
      field: 'biology',
      location: 'Chennai',
      completed_at: '2026-12-24T04:00:00.000Z',
      skipped_at: null,
    }
    const chain = thenableChain({ data: row, error: null })
    mockFrom.mockReturnValueOnce({
      upsert: vi.fn(() => chain),
    })

    const response = await PATCH(
      new Request('http://localhost/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: 'reach_out',
          field: 'biology',
          location: 'Chennai',
          complete: true,
        }),
      }),
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.onboarding.done).toBe(true)
    expect(body.onboarding.goal).toBe('reach_out')
  })

  it('resets so settings can redo onboarding', async () => {
    mockFrom.mockReturnValueOnce({
      upsert: vi.fn(async () => ({ error: null })),
    })

    const response = await PATCH(
      new Request('http://localhost/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      }),
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.onboarding.done).toBe(false)
  })

  it('rejects unauthenticated callers', async () => {
    mockRequire.mockRejectedValueOnce(new Error('Unauthorized'))
    const response = await GET()
    expect(response.status).toBeGreaterThanOrEqual(400)
  })
})
