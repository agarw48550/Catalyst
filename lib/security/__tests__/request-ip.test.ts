import { describe, expect, it, afterEach } from 'vitest'
import { clientIpFromRequest } from '../request-ip'

describe('clientIpFromRequest', () => {
  const prevVercel = process.env.VERCEL
  const prevEnv = process.env.VERCEL_ENV

  afterEach(() => {
    process.env.VERCEL = prevVercel
    process.env.VERCEL_ENV = prevEnv
  })

  it('prefers x-vercel-forwarded-for over spoofable x-forwarded-for', () => {
    process.env.VERCEL = '1'
    const request = new Request('https://example.com', {
      headers: {
        'x-forwarded-for': '1.2.3.4',
        'x-vercel-forwarded-for': '9.9.9.9',
      },
    })
    expect(clientIpFromRequest(request)).toBe('9.9.9.9')
  })

  it('ignores client x-forwarded-for on Vercel when platform headers are missing', () => {
    process.env.VERCEL = '1'
    delete process.env.VERCEL_ENV
    const request = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '1.2.3.4' },
    })
    expect(clientIpFromRequest(request)).toBe('vercel-unknown')
  })
})
