import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const push = vi.fn()
const reload = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: push }),
}))

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({
    isLoaded: true,
    user: {
      publicMetadata: { age: 16 },
      reload,
    },
  }),
}))

vi.mock('@/lib/i18n/context', () => ({
  useLanguage: () => ({
    t: (key: string) => key,
  }),
}))

import { OnboardingWizard } from '../onboarding-wizard'

describe('OnboardingWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
  })

  it('walks the happy path from goal to finish for under-18 reach-out', async () => {
    vi.mocked(global.fetch).mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/api/onboarding') && (!init || init.method === 'GET' || !init.method)) {
        return {
          ok: true,
          json: async () => ({ onboarding: { done: false } }),
        } as Response
      }
      return {
        ok: true,
        json: async () => ({ onboarding: { done: true, goal: 'reach_out' } }),
      } as Response
    })

    render(<OnboardingWizard />)

    await waitFor(() => {
      expect(screen.getByText('onboarding.goalReachOut')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.next' }))

    const field = screen.getByLabelText('onboarding.fieldLabel')
    fireEvent.change(field, { target: { value: 'biology' } })
    const location = screen.getByLabelText('onboarding.locationLabel')
    fireEvent.change(location, { target: { value: 'Chennai' } })

    fireEvent.click(screen.getByRole('button', { name: 'onboarding.finish' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/onboarding',
        expect.objectContaining({ method: 'PATCH' }),
      )
      expect(push).toHaveBeenCalled()
    })
    const href = String(push.mock.calls.at(-1)?.[0] || '')
    expect(href).toContain('/dashboard/find')
    expect(href).toContain('mode=reach_out')
    expect(href).toContain('field=biology')
  })
})
