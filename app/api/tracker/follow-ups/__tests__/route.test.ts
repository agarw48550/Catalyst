import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRequire, mockFrom } = vi.hoisted(() => ({
  mockRequire: vi.fn().mockResolvedValue('user_test'),
  mockFrom: vi.fn(),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequire,
  createSupabaseServerClient: vi.fn(async () => ({ from: mockFrom })),
}))

vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: vi.fn(async () => ({
    users: {
      getUser: vi.fn().mockResolvedValue({
        firstName: 'Ayaan',
        fullName: 'Ayaan Test',
        publicMetadata: { age: 17 },
      }),
    },
  })),
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 29, resetAt: Date.now() }),
  rateLimitHeaders: vi.fn().mockReturnValue({}),
}))

import { GET, POST } from '../route'

function chain(data: unknown, error: unknown = null) {
  const api: Record<string, unknown> = {}
  const self = () => api
  api.select = vi.fn(self)
  api.eq = vi.fn(self)
  api.not = vi.fn(self)
  api.order = vi.fn(self)
  api.limit = vi.fn(async () => ({ data, error }))
  api.maybeSingle = vi.fn(async () => ({ data, error }))
  return api
}

describe('/api/tracker/follow-ups', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequire.mockResolvedValue('user_test')
  })

  it('lists only due follow-ups for the signed-in user', async () => {
    const past = '2020-01-01T12:00:00.000Z'
    const future = '2099-01-01T12:00:00.000Z'
    mockFrom.mockImplementation((table: string) => {
      if (table === 'job_applications') {
        return chain([
          {
            id: 'a1',
            job_title: 'Intern',
            company: 'Acme',
            follow_up_at: past,
            tracker_status: 'applied',
          },
          {
            id: 'a2',
            job_title: 'Later',
            company: 'Beta',
            follow_up_at: future,
            tracker_status: 'saved',
          },
          {
            id: 'a3',
            job_title: 'Rejected role',
            company: 'Nope',
            follow_up_at: past,
            tracker_status: 'rejected',
          },
          {
            id: 'a4',
            job_title: 'Offer role',
            company: 'Yes',
            follow_up_at: past,
            tracker_status: 'offer',
          },
        ])
      }
      return chain([
        {
          id: 'd1',
          company: 'Gamma',
          company_key: 'gamma',
          follow_up_at: past,
          outreach_status: 'sent',
        },
        {
          id: 'd2',
          company: 'Replied Co',
          company_key: 'replied',
          follow_up_at: past,
          outreach_status: 'replied',
        },
      ])
    })

    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.dueCount).toBe(2)
    expect(body.items).toHaveLength(2)
    expect(body.items.every((item: { followUpAt: string }) => item.followUpAt === past)).toBe(true)
    expect(body.items.map((item: { company: string }) => item.company).sort()).toEqual([
      'Acme',
      'Gamma',
    ])
  })

  it('returns 404 when drafting a follow-up for another user id', async () => {
    mockFrom.mockImplementation(() => chain(null))
    const response = await POST(
      new Request('http://localhost/api/tracker/follow-ups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'job', id: 'missing', useAi: false }),
      }),
    )
    expect(response.status).toBe(404)
  })

  it('returns a template follow-up draft without sending', async () => {
    mockFrom.mockImplementation(() =>
      chain({
        job_title: 'Intern',
        company: 'Acme Labs',
        resume_text: 'School projects in biology.',
      }),
    )
    const response = await POST(
      new Request('http://localhost/api/tracker/follow-ups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'job',
          id: '550e8400-e29b-41d4-a716-446655440000',
          useAi: false,
        }),
      }),
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.delivery).toBe('copy_only')
    expect(body.source).toBe('template')
    expect(String(body.body)).toMatch(/Acme Labs/i)
  })

  it('rejects unauthenticated GET', async () => {
    mockRequire.mockRejectedValueOnce(new Error('Unauthorized'))
    const response = await GET()
    expect(response.status).toBeGreaterThanOrEqual(400)
  })
})
