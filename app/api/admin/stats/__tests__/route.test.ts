import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockAuth, mockGetUser, mockGetUserList, mockLoadStats } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockGetUser: vi.fn(),
  mockGetUserList: vi.fn(),
  mockLoadStats: vi.fn(),
}))

vi.mock('@clerk/nextjs/server', () => ({
  auth: mockAuth,
  clerkClient: vi.fn(async () => ({
    users: {
      getUser: mockGetUser,
      getUserList: mockGetUserList,
    },
  })),
}))

vi.mock('@/lib/admin/stats', async () => {
  const actual = await vi.importActual<typeof import('@/lib/admin/stats')>('@/lib/admin/stats')
  return {
    ...actual,
    loadAdminDashboardStats: mockLoadStats,
  }
})

import { GET } from '../route'

const sampleStats = {
  generatedAt: '2026-12-27T00:00:00.000Z',
  users: { clerkTotal: 3, activityRows: 3, activeLast7Days: 2, source: 'clerk' as const },
  recentSignups: [
    {
      id: 'user_1',
      name: 'Test User',
      email: 'hidden-from-non-admin@example.com',
      createdAt: '2026-12-26T00:00:00.000Z',
      lastSignInAt: null,
    },
  ],
  usage: {
    applications: 1,
    applicationsLast7Days: 1,
    interviewSessions: 2,
    interviewSessionsLast7Days: 1,
    coldEmailDrafts: 0,
    masterResumes: 0,
  },
  ai: {
    jobsTotal: 1,
    jobsLast7Days: 1,
    pending: 0,
    processing: 0,
    complete: 0,
    failed: 1,
    cancelled: 0,
    byKind: { resume_tailor: 1 },
    byModel: { unknown: 1 },
    researchFailed: 0,
    researchComplete: 0,
  },
  failedJobs: [
    {
      id: 'job_1',
      userId: 'user_1',
      kind: 'resume_tailor',
      status: 'failed',
      errorCode: 'AI_BUSY',
      errorMessage: 'busy',
      model: null,
      attempt: 1,
      createdAt: '2026-12-26T00:00:00.000Z',
      completedAt: '2026-12-26T00:01:00.000Z',
    },
  ],
  rateLimits: { rows: [], highCount: 0, note: 'n' },
  health: {
    clerk: true,
    supabaseUrl: true,
    supabaseAnon: true,
    supabaseServiceRole: true,
    supabaseReachable: true,
    gemini: true,
    openrouter: false,
    tavily: false,
    mailgun: false,
    resend: false,
    cronSecret: true,
    resumeAiJobsTable: true,
  },
  warnings: [],
}

describe('GET /api/admin/stats gating', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.ADMIN_EMAILS
    mockLoadStats.mockResolvedValue(sampleStats)
  })

  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  it('returns 404 for signed-out users and does not load stats', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(404)
    expect(body).toEqual({ error: 'Not found' })
    expect(JSON.stringify(body)).not.toContain('hidden-from-non-admin@example.com')
    expect(mockGetUser).not.toHaveBeenCalled()
    expect(mockLoadStats).not.toHaveBeenCalled()
  })

  it('returns 404 for signed-in non-admins and does not load stats', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_normal' })
    mockGetUser.mockResolvedValue({
      publicMetadata: { age: 17 },
      emailAddresses: [
        {
          id: 'e1',
          emailAddress: 'student@example.com',
          verification: { status: 'verified' },
        },
      ],
    })
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(404)
    expect(body).toEqual({ error: 'Not found' })
    expect(JSON.stringify(body)).not.toContain('clerkTotal')
    expect(mockLoadStats).not.toHaveBeenCalled()
  })

  it('returns stats for publicMetadata.role admin', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_admin' })
    mockGetUser.mockResolvedValue({
      publicMetadata: { role: 'admin', age: 21 },
      emailAddresses: [],
    })
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.users.clerkTotal).toBe(3)
    expect(mockLoadStats).toHaveBeenCalledTimes(1)
  })

  it('returns stats for a verified ADMIN_EMAILS match', async () => {
    process.env.ADMIN_EMAILS = 'owner@example.com'
    mockAuth.mockResolvedValue({ userId: 'user_owner' })
    mockGetUser.mockResolvedValue({
      publicMetadata: {},
      emailAddresses: [
        {
          id: 'e1',
          emailAddress: 'Owner@Example.com',
          verification: { status: 'verified' },
        },
      ],
    })
    const response = await GET()
    expect(response.status).toBe(200)
    expect(mockLoadStats).toHaveBeenCalledTimes(1)
  })

  it('returns 404 when the allowlisted email is unverified', async () => {
    process.env.ADMIN_EMAILS = 'owner@example.com'
    mockAuth.mockResolvedValue({ userId: 'user_owner' })
    mockGetUser.mockResolvedValue({
      publicMetadata: {},
      emailAddresses: [
        {
          id: 'e1',
          emailAddress: 'owner@example.com',
          verification: { status: 'unverified' },
        },
      ],
    })
    const response = await GET()
    expect(response.status).toBe(404)
    expect(mockLoadStats).not.toHaveBeenCalled()
  })
})
