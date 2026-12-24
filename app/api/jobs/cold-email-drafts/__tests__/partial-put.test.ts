import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRequire, mockUpsert, upsertPayload, existingDraft } = vi.hoisted(() => {
  const upsertPayload: { last: Record<string, unknown> | null } = { last: null }
  const existingDraft: { row: { id: string; follow_up_at: string | null } | null } = {
    row: { id: 'd1', follow_up_at: null },
  }
  const mockUpsert = vi.fn((row: Record<string, unknown>) => {
    upsertPayload.last = row
    const chain: Record<string, unknown> = {}
    const self = () => chain
    chain.select = vi.fn(self)
    chain.maybeSingle = vi.fn(async () => ({
      data: {
        id: 'd1',
        company_key: 'acme',
        company: 'Acme',
        to_address: '',
        subject: 'Kept subject',
        body: 'Kept body that must not wipe',
        outreach_status: row.outreach_status || 'draft',
        updated_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
      error: null,
    }))
    return chain
  })
  return {
    mockRequire: vi.fn().mockResolvedValue('user_test'),
    mockUpsert,
    upsertPayload,
    existingDraft,
  }
})

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequire,
  createSupabaseServerClient: vi.fn(async () => ({
    from: () => ({
      upsert: mockUpsert,
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({ data: existingDraft.row, error: null })),
          })),
        })),
      })),
    }),
  })),
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 59, resetAt: Date.now() }),
  rateLimitHeaders: () => ({}),
}))

import { PUT } from '../route'

describe('PUT /api/jobs/cold-email-drafts partial update', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    upsertPayload.last = null
    existingDraft.row = { id: 'd1', follow_up_at: null }
    mockRequire.mockResolvedValue('user_test')
  })

  it('does not write body/subject when only outreach status is sent', async () => {
    const response = await PUT(
      new Request('http://localhost/api/jobs/cold-email-drafts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: 'Acme',
          companyKey: 'acme',
          outreachStatus: 'sent',
          suggestFollowUp: true,
        }),
      }),
    )
    expect(response.status).toBe(200)
    expect(upsertPayload.last).toBeTruthy()
    expect(upsertPayload.last).not.toHaveProperty('body')
    expect(upsertPayload.last).not.toHaveProperty('subject')
    expect(upsertPayload.last?.outreach_status).toBe('sent')
  })

  it('returns 404 for status-only PUT when no draft exists', async () => {
    existingDraft.row = null
    const response = await PUT(
      new Request('http://localhost/api/jobs/cold-email-drafts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: 'Missing Co',
          companyKey: 'missing',
          outreachStatus: 'sent',
        }),
      }),
    )
    expect(response.status).toBe(404)
    expect(mockUpsert).not.toHaveBeenCalled()
  })
})
