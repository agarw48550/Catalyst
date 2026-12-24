import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ children }: any) => <>{children}</>,
  SignInButton: ({ children }: any) => <>{children}</>,
  SignUpButton: ({ children }: any) => <>{children}</>,
  UserButton: () => <div>User menu</div>,
}))

vi.mock('@/lib/i18n/context', () => ({
  useLanguage: () => ({
    t: (key: string) =>
      ({
        'nav.dashboard': 'Dashboard',
        'nav.tracker': 'Tracker',
        'nav.resume': 'Resume',
        'nav.jobs': 'Jobs',
        'nav.login': 'Login',
        'nav.signup': 'Sign Up',
        'nav.getStarted': 'Get Started',
      }[key] || key),
  }),
  LanguageToggle: () => <button type="button">Language</button>,
}))

vi.mock('@/components/theme-toggle', () => ({
  ThemeToggle: () => <button type="button">Theme</button>,
}))

import { AppHeader } from '../app-header'

describe('AppHeader', () => {
  it('links the dashboard and live job search', () => {
    render(<AppHeader />)

    expect(screen.getAllByRole('link', { name: /dashboard/i }).length).toBeGreaterThan(0)
    const trackerLinks = screen.getAllByRole('link', { name: /^tracker$/i })
    expect(trackerLinks.length).toBeGreaterThan(0)
    expect(trackerLinks[0]).toHaveAttribute('href', '/dashboard/tracker')
    const jobLinks = screen.getAllByRole('link', { name: /^jobs$/i })
    expect(jobLinks.length).toBeGreaterThan(0)
    expect(jobLinks[0]).toHaveAttribute('href', '/dashboard/find')
    expect(screen.getByRole('link', { name: /get started/i })).toBeInTheDocument()
    const resumeLinks = screen.getAllByRole('link', { name: /^resume$/i })
    expect(resumeLinks.length).toBeGreaterThan(0)
    expect(resumeLinks[0]).toHaveAttribute('href', '/dashboard/resume')
  })

  it('does not render removed feature links', () => {
    render(<AppHeader />)

    expect(screen.queryByRole('link', { name: /interview/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^research$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /settings/i })).not.toBeInTheDocument()
  })
})
