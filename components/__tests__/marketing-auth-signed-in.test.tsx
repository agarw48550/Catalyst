import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

const useAuth = vi.fn()

vi.mock('@clerk/nextjs', () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  UserButton: () => <div data-testid="user-button">User menu</div>,
  useAuth: () => useAuth(),
}))

vi.mock('@/components/clerk-provider', async () => {
  const actual = await vi.importActual<typeof import('@/components/clerk-provider')>(
    '@/components/clerk-provider'
  )
  return {
    ...actual,
    useClerkBoot: () => ({
      ready: true,
      expectSession: true,
      ensureReady: () => undefined,
    }),
    MarketingClerkIsland: ({ children }: { children: ReactNode }) => <>{children}</>,
  }
})

vi.mock('@/lib/i18n/context', () => ({
  useLanguage: () => ({
    t: (key: string) => key,
    lang: 'en',
  }),
}))

describe('MarketingNavAuth signed-in', () => {
  beforeEach(() => {
    useAuth.mockReset()
  })

  it('renders UserButton when Clerk reports a session (UI components path)', async () => {
    useAuth.mockReturnValue({ isLoaded: true, isSignedIn: true })
    const { MarketingNavAuth } = await import('@/components/marketing-auth')
    render(<MarketingNavAuth />)
    expect(await screen.findByTestId('user-button')).toBeTruthy()
    expect(screen.queryByText('nav.login')).toBeNull()
  })

  it('keeps reserved pending slot while Clerk is loading for an expected session', async () => {
    useAuth.mockReturnValue({ isLoaded: false, isSignedIn: false })
    const { ClerkNavActions } = await import('@/components/marketing-auth-clerk')
    const { container } = render(
      <ClerkNavActions
        signedOut={<span>signed-out</span>}
        expectSession
        pending={<span data-testid="pending-slot">pending</span>}
      />
    )
    expect(screen.getByTestId('pending-slot')).toBeTruthy()
    expect(container.querySelector('.hm-auth-slot--nav')).toBeTruthy()
    expect(screen.queryByText('signed-out')).toBeNull()
  })
})
