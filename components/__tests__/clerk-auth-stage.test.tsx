import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sso = vi.fn().mockResolvedValue({ error: null })
const password = vi.fn()
const sendEmailCode = vi.fn()
const verifyEmailCode = vi.fn()
const finalize = vi.fn()
const update = vi.fn()
const setActive = vi.fn()

const signInState = {
  status: null as string | null,
  password: vi.fn(),
  emailCode: {
    sendCode: vi.fn().mockResolvedValue({ error: null }),
    verifyCode: vi.fn().mockResolvedValue({ error: null }),
  },
  finalize: vi.fn(),
  sso,
}

const signUpState = {
  id: 'su_1',
  status: null as string | null,
  unverifiedFields: [] as string[],
  missingFields: [] as string[],
  update,
  verifications: {
    emailAddress: { status: null as string | null, strategy: null as string | null },
  },
  sso,
  password,
  verificationsApi: undefined as unknown,
  finalize,
  createdSessionId: null as string | null,
}

vi.mock('@clerk/nextjs', () => ({
  useClerk: () => ({
    loaded: true,
    setActive,
    client: {
      signUp: {
        __internal_future: signUpState,
      },
    },
  }),
  useSignIn: () => ({
    signIn: signInState,
    fetchStatus: 'idle',
  }),
  useSignUp: () => ({
    signUp: {
      id: signUpState.id,
      status: signUpState.status,
      unverifiedFields: signUpState.unverifiedFields,
      missingFields: signUpState.missingFields,
      sso,
      password,
      update,
      verifications: { sendEmailCode, verifyEmailCode },
      finalize,
      createdSessionId: signUpState.createdSessionId,
    },
    fetchStatus: 'idle',
  }),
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
  beforeEach(() => {
    vi.clearAllMocks()
    signInState.status = null
    signInState.password.mockResolvedValue({ error: null })
    signInState.emailCode.sendCode.mockResolvedValue({ error: null })
    signInState.emailCode.verifyCode.mockResolvedValue({ error: null })
    signUpState.status = null
    signUpState.unverifiedFields = []
    signUpState.missingFields = []
    signUpState.createdSessionId = null
    signUpState.verifications.emailAddress = { status: null, strategy: null }
    setActive.mockResolvedValue(undefined)
    password.mockImplementation(async () => {
      signUpState.status = 'missing_requirements'
      signUpState.unverifiedFields = ['email_address']
      signUpState.missingFields = []
      return { error: null }
    })
    update.mockResolvedValue({ error: null })
    sendEmailCode.mockImplementation(async () => {
      signUpState.verifications.emailAddress = { status: 'unverified', strategy: 'email_code' }
      return { error: null }
    })
    verifyEmailCode.mockResolvedValue({ error: null })
    finalize.mockResolvedValue({ error: null })
  })

  it('shows the email code step when password sign-in needs a second factor', async () => {
    signInState.password.mockImplementation(async () => {
      signInState.status = 'needs_second_factor'
      return { error: null }
    })

    render(<ClerkAuthStage mode="sign-in" />)
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'aanya@example.com' } })
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /check your email/i })).toBeInTheDocument()
    })
    expect(signInState.emailCode.sendCode).toHaveBeenCalledWith({ emailAddress: 'aanya@example.com' })
    expect(screen.queryByText(/needs another verification step/i)).not.toBeInTheDocument()
  })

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
    expect(screen.getByText(/jobs and internships open at age 12/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^age$/i)).toHaveAttribute('aria-describedby', 'auth-age-hint')
  })

  it('keeps the Clerk captcha mount inside the sign-up form before create', () => {
    render(<ClerkAuthStage mode="sign-up" />)
    const captcha = document.getElementById('clerk-captcha')
    expect(captcha).toBeTruthy()
    expect(captcha?.closest('form')).toBeTruthy()
    expect(screen.queryByText(/if a human check appears/i)).not.toBeInTheDocument()
  })

  it('keeps form-level sign-up errors off the input fields', async () => {
    password.mockResolvedValue({ error: { message: 'That email is taken.' } })
    render(<ClerkAuthStage mode="sign-up" />)
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aanya Mehta' } })
    fireEvent.change(screen.getByLabelText(/^age$/i), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'aanya@example.com' } })
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/that email is taken/i)
    })
    expect(password).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText(/full name/i)).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(/^age$/i)).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(/^email$/i)).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(/^password$/i)).not.toHaveAttribute('aria-invalid')
  })

  it('sends the email code once and then verifies that same code', async () => {
    render(<ClerkAuthStage mode="sign-up" />)
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aanya Mehta' } })
    fireEvent.change(screen.getByLabelText(/^age$/i), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'aanya@example.com' } })
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /check your email/i })).toBeInTheDocument()
    })
    expect(sendEmailCode).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/we sent a 6-digit code to aanya@example.com/i)).toBeInTheDocument()

    signUpState.status = 'complete'
    signUpState.unverifiedFields = []
    signUpState.createdSessionId = 'sess_1'
    fireEvent.change(screen.getByLabelText(/email code/i), { target: { value: '712664' } })
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }))

    await waitFor(() => {
      expect(verifyEmailCode).toHaveBeenCalledWith({ code: '712664' })
    })
    expect(sendEmailCode).toHaveBeenCalledTimes(1)
    expect(setActive).toHaveBeenCalledWith(expect.objectContaining({ session: 'sess_1' }))
  })

  it('finishes sign-up after a correct code even when Clerk still required a username', async () => {
    password.mockImplementation(async () => {
      signUpState.status = 'missing_requirements'
      signUpState.unverifiedFields = ['email_address']
      signUpState.missingFields = ['username']
      return { error: null }
    })
    verifyEmailCode.mockImplementation(async () => {
      signUpState.unverifiedFields = []
      signUpState.status = 'missing_requirements'
      signUpState.missingFields = ['username']
      return { error: null }
    })
    update.mockImplementation(async () => {
      signUpState.missingFields = []
      if (signUpState.unverifiedFields.includes('email_address')) {
        signUpState.status = 'missing_requirements'
      } else {
        signUpState.status = 'complete'
        signUpState.createdSessionId = 'sess_1'
      }
      return { error: null }
    })

    render(<ClerkAuthStage mode="sign-up" />)
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aanya Mehta' } })
    fireEvent.change(screen.getByLabelText(/^age$/i), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'aanya@example.com' } })
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /check your email/i })).toBeInTheDocument()
    })
    expect(password).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'aanya',
        firstName: 'Aanya',
        lastName: 'Mehta',
      })
    )
    expect(sendEmailCode).toHaveBeenCalledTimes(1)

    fireEvent.change(screen.getByLabelText(/email code/i), { target: { value: '712664' } })
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith({ username: 'aanya' })
    })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Aanya', lastName: 'Mehta' })
    )
    expect(setActive).toHaveBeenCalledWith(expect.objectContaining({ session: 'sess_1' }))
    expect(screen.queryByText(/that code did not work/i)).not.toBeInTheDocument()
  })

  it('updates leftover requirements after a correct code, then sets the session active', async () => {
    password.mockImplementation(async () => {
      signUpState.status = 'missing_requirements'
      signUpState.unverifiedFields = ['email_address']
      signUpState.missingFields = []
      return { error: null }
    })
    verifyEmailCode.mockImplementation(async () => {
      signUpState.unverifiedFields = []
      signUpState.status = 'missing_requirements'
      signUpState.missingFields = ['username', 'first_name', 'last_name']
      return { error: null }
    })
    update.mockImplementation(async (payload: { username?: string; firstName?: string; lastName?: string }) => {
      signUpState.missingFields = signUpState.missingFields.filter((field) => {
        if (field === 'username' && payload.username) return false
        if (field === 'first_name' && payload.firstName) return false
        if (field === 'last_name' && payload.lastName) return false
        return true
      })
      if (
        signUpState.missingFields.length === 0 &&
        !signUpState.unverifiedFields.includes('email_address')
      ) {
        signUpState.status = 'complete'
        signUpState.createdSessionId = 'sess_ready'
      }
      return { error: null }
    })

    render(<ClerkAuthStage mode="sign-up" />)
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aanya Mehta' } })
    fireEvent.change(screen.getByLabelText(/^age$/i), { target: { value: '16' } })
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'aanya@example.com' } })
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /check your email/i })).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText(/email code/i), { target: { value: '712664' } })
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }))

    await waitFor(() => {
      expect(update).toHaveBeenCalled()
    })
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(setActive.mock.invocationCallOrder[0])
    expect(setActive).toHaveBeenCalledWith(expect.objectContaining({ session: 'sess_ready' }))
    expect(screen.queryByText(/try again/i)).not.toBeInTheDocument()
  })
})
