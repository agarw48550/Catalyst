import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { JobMatchItem } from '@/lib/jobs/match-schema'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}))

vi.mock('@/components/company-logo', () => ({
  CompanyLogo: () => <span data-testid="logo" />,
}))

vi.mock('@/lib/i18n/context', async () => {
  const { translations } = await import('@/lib/i18n/translations')
  return {
    useLanguage: () => ({
      t: (key: string) => (translations.en as Record<string, string>)[key] || key,
      lang: 'en',
    }),
  }
})

import { JobMatchCard } from '../job-match-card'

function match(overrides: Partial<JobMatchItem> = {}): JobMatchItem {
  return {
    url: 'https://example.com/jobs/1',
    title: 'Software Engineer',
    company: 'Acme',
    location: 'Singapore',
    jobType: 'internship',
    source: 'web',
    details: 'Build tools with mentors.',
    whySuggested: 'It mentions Python, which fits because you want to use Python.',
    steps: ['Open the listing.'],
    ...overrides,
  }
}

describe('JobMatchCard why-it-fits section', () => {
  it('renders the why section when there is overlap copy', () => {
    render(<JobMatchCard match={match()} />)
    expect(screen.getByText('Why this role fits')).toBeInTheDocument()
    expect(screen.getByText(/It mentions Python/i)).toBeInTheDocument()
  })

  it('hides the why heading and body when whySuggested is empty', () => {
    render(<JobMatchCard match={match({ whySuggested: '   ' })} />)
    expect(screen.queryByText('Why this role fits')).not.toBeInTheDocument()
  })
})
