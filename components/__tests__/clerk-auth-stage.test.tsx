import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const sso = vi.fn().mockResolvedValue({ error: null })

vi.mock('@clerk/nextjs', () => ({
  useSignIn: () => ({ signIn: { sso, password: vi.fn(), emailCode: { sendCode: vi.fn(), verifyCode: vi.fn() }, finalize: vi.fn(), status: null }, fetchStatus: 'idle' }),
  useSignUp: () => ({ signUp: { sso, password: vi.fn(), verifications: { sendEmailCode: vi.fn(), verifyEmailCode: vi.fn() }, finalize: vi.fn(), status: null }, fetchStatus: 'idle' }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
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

vi.mock('@/components/blueprint-stage', () => ({
  BlueprintStage: () => <div>Blueprint</div>,
}))

import { ClerkAuthStage } from '../auth/clerk-auth-stage'

describe('ClerkAuthStage', () => {
  it('offers Google and Apple on the custom sign-in stage', () => {
    render(<ClerkAuthStage mode="sign-in" />)
    const google = screen.getByRole('button', { name: /continue with google/i })
    const apple = screen.getByRole('button', { name: /continue with apple/i })
    expect(google.querySelector('svg')).toBeTruthy()
    expect(apple.querySelector('svg')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(sso).toHaveBeenCalled()
  })

  it('asks for age when creating an account', () => {
    render(<ClerkAuthStage mode="sign-up" />)
    expect(screen.getByLabelText(/^age$/i)).toBeInTheDocument()
    expect(screen.getByText(/which jobs and internships you can apply for/i)).toBeInTheDocument()
  })
})
