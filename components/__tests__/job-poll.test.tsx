import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { publicMetadata: { age: 20 } } }),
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

describe('JobPollForm', () => {
  it('offers clickable job and internship choices plus filter chips', () => {
    render(<JobPollForm onSubmit={() => undefined} busy={false} />)
    expect(screen.getByRole('radio', { name: /internship/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^job/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /remote/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /entry/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /find matches/i })).toBeInTheDocument()
  })
})
