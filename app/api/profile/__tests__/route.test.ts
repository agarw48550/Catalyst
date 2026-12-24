import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGetUser, mockUpdateUserMetadata } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdateUserMetadata: vi.fn(),
}))

vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: vi.fn(async () => ({
    users: {
      getUser: mockGetUser,
      updateUserMetadata: mockUpdateUserMetadata,
    },
  })),
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: vi.fn().mockResolvedValue('user_test'),
}))

import { GET, PATCH } from '../route'

describe('PATCH /api/profile DOB clear', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({
      publicMetadata: { age: 17 },
      privateMetadata: { dateOfBirth: '2009-05-01' },
    })
    mockUpdateUserMetadata.mockImplementation(async (_id: string, payload: {
      publicMetadata?: Record<string, unknown>
      privateMetadata?: Record<string, unknown>
    }) => {
      // Simulate Clerk merge: null overwrites prior DOB.
      mockGetUser.mockResolvedValue({
        publicMetadata: {
          age: payload.publicMetadata?.age ?? 17,
          dateOfBirth: payload.publicMetadata?.dateOfBirth ?? null,
        },
        privateMetadata: {
          dateOfBirth: payload.privateMetadata?.dateOfBirth ?? null,
          age: payload.privateMetadata?.age,
        },
      })
      return {}
    })
  })

  it('clears DOB with null so a following GET returns null', async () => {
    // Keep age at the DOB-derived value (2009-05-01 → 17 in Dec 2026); lowering without DOB is rejected.
    const patch = await PATCH(
      new Request('http://localhost/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ age: 17, dateOfBirth: null }),
      }),
    )
    const patchBody = await patch.json()
    expect(patch.status).toBe(200)
    expect(patchBody.dateOfBirth).toBeNull()
    expect(mockUpdateUserMetadata).toHaveBeenCalledWith(
      'user_test',
      expect.objectContaining({
        privateMetadata: expect.objectContaining({ dateOfBirth: null, age: 17 }),
        publicMetadata: expect.objectContaining({ dateOfBirth: null, age: 17 }),
      }),
    )

    const get = await GET()
    const getBody = await get.json()
    expect(get.status).toBe(200)
    expect(getBody.dateOfBirth).toBeNull()
    expect(getBody.age).toBe(17)
  })
})
