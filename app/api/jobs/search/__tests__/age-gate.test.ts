import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockAuth, mockGetUser, mockSearch } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockGetUser: vi.fn(),
  mockSearch: vi.fn(),
}))

vi.mock('@clerk/nextjs/server', () => ({
  auth: mockAuth,
  clerkClient: vi.fn(async () => ({
    users: { getUser: mockGetUser },
  })),
}))

vi.mock('@/lib/jobs/public-search', () => ({
  searchPublicJobs: mockSearch,
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 29, resetAt: Date.now() }),
  rateLimitHeaders: () => ({}),
}))

import { GET } from '../route'

describe('GET /api/jobs/search age gate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSearch.mockResolvedValue({ ok: true, jobs: [{ id: '1' }], notice: null })
  })

  it('returns 403 for signed-in under-12 users', async () => {
    mockAuth.mockResolvedValue({ userId: 'u1' })
    mockGetUser.mockResolvedValue({ publicMetadata: { age: 11 }, privateMetadata: {} })
    const response = await GET(
      new Request('http://localhost/api/jobs/search?query=software&location=Singapore'),
    )
    expect(response.status).toBe(403)
    expect(mockSearch).not.toHaveBeenCalled()
  })

  it('allows anonymous search', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const response = await GET(
      new Request('http://localhost/api/jobs/search?query=software&location=Singapore'),
    )
    expect(response.status).toBe(200)
    expect(mockSearch).toHaveBeenCalled()
  })
})
