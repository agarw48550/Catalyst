import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AuthErrorBoundary } from '@/components/auth-error-boundary'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function Boom(): never {
  throw new Error('Clerk was not loaded with Ui components')
}

describe('AuthErrorBoundary', () => {
  it('isolates a Clerk UI crash so the page fallback stays up', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <div>
        <p>page content</p>
        <AuthErrorBoundary fallback={<button type="button">Sign in</button>}>
          <Boom />
        </AuthErrorBoundary>
      </div>
    )
    expect(screen.getByText('page content')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    spy.mockRestore()
    errorSpy.mockRestore()
  })

  it('marketing Clerk island does not disable UI component prefetch', () => {
    const source = readFileSync(
      join(process.cwd(), 'components/marketing-clerk-island.tsx'),
      'utf8'
    )
    expect(source).not.toMatch(/prefetchUI\s*=\s*\{\s*false\s*\}/)
    expect(source).toMatch(/ClerkProvider/)
  })
})
