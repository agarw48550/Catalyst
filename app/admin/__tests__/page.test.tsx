import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGetAdminAccess, mockLoadStats, mockNotFound } = vi.hoisted(() => ({
  mockGetAdminAccess: vi.fn(),
  mockLoadStats: vi.fn(),
  mockNotFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

vi.mock('next/navigation', () => ({
  notFound: mockNotFound,
}))

vi.mock('@/lib/auth/admin', () => ({
  getAdminAccess: mockGetAdminAccess,
}))

vi.mock('@/lib/admin/stats', () => ({
  loadAdminDashboardStats: mockLoadStats,
  sanitizeAdminDashboardStats: (stats: unknown) => stats,
}))

vi.mock('@/components/app-shell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

vi.mock('../admin-dashboard', () => ({
  AdminDashboard: () => <div>Admin dashboard</div>,
}))

import AdminPage from '../page'

describe('AdminPage gating', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns notFound for non-admins and does not load stats', async () => {
    mockGetAdminAccess.mockResolvedValue({ ok: false, reason: 'forbidden' })
    await expect(AdminPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mockNotFound).toHaveBeenCalled()
    expect(mockLoadStats).not.toHaveBeenCalled()
  })

  it('returns notFound for signed-out users and does not load stats', async () => {
    mockGetAdminAccess.mockResolvedValue({ ok: false, reason: 'unauthenticated' })
    await expect(AdminPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mockLoadStats).not.toHaveBeenCalled()
  })

  it('loads stats for admins', async () => {
    mockGetAdminAccess.mockResolvedValue({ ok: true, userId: 'user_admin', via: 'role' })
    mockLoadStats.mockResolvedValue({ generatedAt: 'now' })
    const ui = await AdminPage()
    expect(mockLoadStats).toHaveBeenCalledTimes(1)
    expect(ui).toBeTruthy()
  })
})
