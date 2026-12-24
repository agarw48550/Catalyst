import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { JobPoll } from '@/lib/jobs/poll'

const clerkState = { age: 20 as number | null }

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { publicMetadata: { age: clerkState.age } } }),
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

import { JobPollForm } from '../job-poll'

const EMPTY: JobPoll = {
  kind: 'internship',
  field: '',
  location: '',
  workplace: 'any',
  skills: '',
  language: 'en',
}

function renderPoll(overrides: Partial<JobPoll> = {}) {
  return render(
    <JobPollForm
      value={{ ...EMPTY, ...overrides }}
      onChange={() => undefined}
      onSubmit={() => undefined}
      busy={false}
    />
  )
}

describe('JobPollForm', () => {
  beforeEach(() => {
    clerkState.age = 20
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/jobs/location/resolve')) {
          return new Response(JSON.stringify({ location: { label: 'Singapore' } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (url.includes('/api/jobs/location/suggest')) {
          return new Response(JSON.stringify({ suggestions: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response('{}', { status: 200 })
      })
    )
  })

  it('offers clickable job and internship choices plus filter chips', () => {
    renderPoll()
    expect(screen.getByRole('radio', { name: /internship/i })).toBeEnabled()
    expect(screen.getByRole('radio', { name: /^job/i })).toBeEnabled()
    expect(screen.getByRole('button', { name: /remote/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /entry/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /find matches/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^entry$/i })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /i am flexible/i })).toHaveAttribute('aria-pressed', 'false')
  })

  it.each([12, 13, 17, 18])('lets age %i choose a job or an internship', (age) => {
    clerkState.age = age
    renderPoll()
    expect(screen.getByRole('radio', { name: /^job/i })).toBeEnabled()
    expect(screen.getByRole('radio', { name: /internship/i })).toBeEnabled()
  })

  it('closes job search at age 11', () => {
    clerkState.age = 11
    renderPoll()
    expect(screen.getByText(/at least 12/i)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /^job/i })).not.toBeInTheDocument()
  })
})
