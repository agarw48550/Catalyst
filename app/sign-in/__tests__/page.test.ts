import { describe, expect, it, vi } from 'vitest'

const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})

vi.mock('next/navigation', () => ({
  redirect: (url: string) => redirect(url),
}))

vi.mock('../sign-in-ticket', () => ({
  SignInTicket: () => null,
}))

import SignInPage from '../page'

describe('SignInPage', () => {
  it('sends plain visits to the login form', async () => {
    redirect.mockClear()
    await expect(SignInPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      'REDIRECT:/auth/login'
    )
  })

  it('keeps the ticket flow when a Clerk ticket is present', async () => {
    redirect.mockClear()
    const result = await SignInPage({
      searchParams: Promise.resolve({ __clerk_ticket: 'ticket-1' }),
    })
    expect(redirect).not.toHaveBeenCalled()
    expect(result).toBeTruthy()
  })
})
