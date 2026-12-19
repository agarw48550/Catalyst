import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render } from '@testing-library/react'

const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}))

vi.mock('@clerk/nextjs', () => ({
  useAuth: vi.fn(),
}))

import { useAuth } from '@clerk/nextjs'
import { RedirectIfSignedIn } from '../auth/redirect-if-signed-in'

const mockUseAuth = vi.mocked(useAuth)

describe('RedirectIfSignedIn', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does nothing while auth is loading', () => {
    mockUseAuth.mockReturnValue({ isLoaded: false, isSignedIn: false } as any)
    render(<RedirectIfSignedIn />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('redirects signed-in users to the dashboard', () => {
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true } as any)
    render(<RedirectIfSignedIn />)
    expect(replace).toHaveBeenCalledWith('/dashboard')
  })

  it('leaves signed-out users on auth pages', () => {
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false } as any)
    render(<RedirectIfSignedIn />)
    expect(replace).not.toHaveBeenCalled()
  })
})