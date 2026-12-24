import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}))

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ isLoaded: true, user: { id: 'user_1' } }),
}))

vi.mock('@/components/app-shell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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

import ResumePage from '../page'

describe('ResumePage', () => {
  it('routes signed-in users to the master resume page', async () => {
    render(<ResumePage />)
    expect(await screen.findByText(/loading/i)).toBeInTheDocument()
    await vi.waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/dashboard/resume')
    })
  })
})
