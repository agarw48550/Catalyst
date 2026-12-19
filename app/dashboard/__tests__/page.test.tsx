import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}))

vi.mock('@/components/app-header', () => ({
  AppHeader: () => <div>Header</div>,
}))

vi.mock('@/components/app-shell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => (
    <div>
      <div>Header</div>
      <main id="main-content">{children}</main>
    </div>
  ),
}))

vi.mock('@clerk/nextjs', () => ({
  useUser: vi.fn(),
}))

vi.mock('@/lib/i18n/context', async () => {
  const { translations } = await import('@/lib/i18n/translations')
  return {
    useLanguage: () => ({ t: (key: string) => (translations.en as Record<string, string>)[key] || key }),
    LANG_LABELS: { en: 'English', hi: 'Hindi', mr: 'Marathi', or: 'Odia' },
  }
})

import { useUser } from '@clerk/nextjs'
import DashboardPage from '../page'

const mockUseUser = vi.mocked(useUser)

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ applications: [] }),
    }) as typeof fetch
  })

  it('shows a loading state while auth is loading', () => {
    mockUseUser.mockReturnValue({
      isLoaded: false,
      user: null,
    } as any)

    render(<DashboardPage />)
    expect(screen.getByText(/opening your dashboard/i)).toBeInTheDocument()
    expect(screen.queryByText(/add a job\/internship/i)).not.toBeInTheDocument()
  })

  it('renders the saved jobs dashboard with empty state', async () => {
    mockUseUser.mockReturnValue({
      isLoaded: true,
      user: { firstName: 'Jane', primaryEmailAddress: { emailAddress: 'jane@example.com' } },
    } as any)

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.getByText(/no saved jobs yet/i)).toBeInTheDocument()
    })
    const addLinks = screen.getAllByRole('link', { name: /add a job\/internship/i })
    expect(addLinks[0]).toHaveAttribute('href', '/dashboard/new')
    expect(screen.getAllByRole('link', { name: /find a job\/internship/i })[0]).toHaveAttribute('href', '/dashboard/find')
  })

  it('prefers full name or first and last over first name alone in the welcome', async () => {
    mockUseUser.mockReturnValue({
      isLoaded: true,
      user: {
        firstName: 'Aanya',
        lastName: 'Mehta',
        fullName: 'Aanya Mehta',
        primaryEmailAddress: { emailAddress: 'aanya@example.com' },
      },
    } as any)

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.getByText(/Aanya Mehta/)).toBeInTheDocument()
    })
  })

  it('lists applications when API returns data', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        applications: [{
          id: 'abc',
          job_title: 'Software Engineer',
          company: 'Razorpay',
          language: 'en',
          resume_text: 'Saved resume',
          listing_kind: 'job',
          updated_at: new Date().toISOString(),
        }],
      }),
    }) as typeof fetch

    mockUseUser.mockReturnValue({
      isLoaded: true,
      user: { firstName: 'Jane' },
    } as any)

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.getByText('Software Engineer')).toBeInTheDocument()
      expect(screen.getByText('Razorpay')).toBeInTheDocument()
    })
  })

  it('shows a friendly message when saved jobs are unavailable', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        errorCode: 'DATA_UNAVAILABLE',
        error: 'Saved jobs, resumes, and interviews are temporarily unavailable. Please try again later.',
      }),
    }) as typeof fetch

    mockUseUser.mockReturnValue({
      isLoaded: true,
      user: { firstName: 'Jane' },
    } as any)

    render(<DashboardPage />)

    await waitFor(() => {
      expect(
        screen.getByText(/saved jobs are paused in this preview|temporarily unavailable/i)
      ).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveClass('hm-dash__notice')
    })
  })
})
