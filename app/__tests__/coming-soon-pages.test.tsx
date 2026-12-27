import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}))

const replace = vi.fn()
const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  redirect: (url: string) => redirect(url),
}))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: 'signed-in' | 'signed-out'; children: React.ReactNode }) =>
    when === 'signed-out' ? children : null,
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useUser: () => ({ isLoaded: true, user: null }),
  ClerkLoaded: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ClerkLoading: () => null,
  UserProfile: () => <div>Clerk account</div>,
}))

vi.mock('@/components/marketing-chrome', () => ({
  MarketingNav: () => <div>Nav</div>,
  MarketingFooter: () => <div>Footer</div>,
}))

vi.mock('@/components/app-header', () => ({
  AppHeader: () => <div>Header</div>,
}))

vi.mock('@/components/blueprint-stage', () => ({
  BlueprintStage: () => <div>Blueprint</div>,
}))

vi.mock('@/lib/i18n/context', async () => {
  const { translations } = await import('@/lib/i18n/translations')
  return {
    useLanguage: () => ({
      t: (key: string) => (translations.en as Record<string, string>)[key] || key,
      lang: 'en',
    }),
    LanguageToggle: () => <button type="button">Language</button>,
  }
})

vi.mock('@/components/scroll-reveal', () => ({
  ScrollReveal: ({ children, ...props }: any) => <div {...props}>{children}</div>,
}))

import InterviewPage from '../interview/page'
import JobsPage from '../jobs/page'
import ResearchPage from '../research/page'
import SettingsPage from '../settings/[[...settings]]/page'

describe('coming soon product pages', () => {
  it('asks visitors to sign in before practicing an interview', () => {
    render(<InterviewPage />)

    expect(screen.getByRole('heading', { name: /ai interview coach/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /sign in to practice the interview/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /get started/i })).toHaveAttribute('href', '/auth/signup')
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument()
  })

  it('renders public job search before signup', async () => {
    render(<JobsPage />)

    expect(await screen.findByRole('heading', { name: /job search/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/role or keywords/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /find a job\/internship/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /sign in to find a job or internship/i })).not.toBeInTheDocument()
  })

  it('redirects the legacy research URL to the application tracker', () => {
    redirect.mockClear()
    expect(() => ResearchPage()).toThrow('REDIRECT:/dashboard/tracker')
  })

  it('opens Clerk account management on settings', () => {
    render(<SettingsPage />)

    expect(screen.getByRole('heading', { name: /settings/i })).toBeInTheDocument()
    expect(screen.getByText(/clerk account/i)).toBeInTheDocument()
    expect(screen.queryByText(/on the roadmap/i)).not.toBeInTheDocument()
  })
})
