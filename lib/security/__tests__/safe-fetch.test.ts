import { describe, expect, it, vi } from 'vitest'
import { SafeFetchError, ipv4FromMappedV6, isPrivateOrBlockedIp, safeFetch } from '../safe-fetch'

describe('isPrivateOrBlockedIp / mapped IPv6', () => {
  it('treats hex-form IPv4-mapped loopback as private', () => {
    expect(ipv4FromMappedV6('::ffff:127.0.0.1')).toBe('127.0.0.1')
    expect(ipv4FromMappedV6('::ffff:7f00:1')).toBe('127.0.0.1')
    expect(ipv4FromMappedV6('[::ffff:7f00:1]')).toBe('127.0.0.1')
    expect(isPrivateOrBlockedIp('::ffff:7f00:1')).toBe(true)
    expect(isPrivateOrBlockedIp('[::ffff:7f00:1]')).toBe(true)
    expect(isPrivateOrBlockedIp('::ffff:127.0.0.1')).toBe(true)
  })
})

describe('safeFetch', () => {
  it('rejects loopback hosts before fetching', async () => {
    const fetchImpl = vi.fn()
    await expect(
      safeFetch('http://127.0.0.1/secret', { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(SafeFetchError)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects URL-normalized IPv4-mapped loopback before fetching', async () => {
    const fetchImpl = vi.fn()
    // WHATWG URL turns ::ffff:127.0.0.1 into [::ffff:7f00:1]
    await expect(
      safeFetch('http://[::ffff:127.0.0.1]:8080/secret', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(SafeFetchError)
    await expect(
      safeFetch('http://[::ffff:7f00:1]/secret', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(SafeFetchError)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('always DNS-checks even when fetchImpl is injected', async () => {
    const fetchImpl = vi.fn()
    const lookupFn = vi.fn(async () => ['127.0.0.1'])
    await expect(
      safeFetch('https://evil.example/role', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        lookupFn,
      }),
    ).rejects.toBeInstanceOf(SafeFetchError)
    expect(lookupFn).toHaveBeenCalledWith('evil.example')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects non-http schemes', async () => {
    await expect(safeFetch('file:///etc/passwd')).rejects.toBeInstanceOf(SafeFetchError)
  })

  it('re-checks redirect targets', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        }),
      )
    await expect(
      safeFetch('https://example.com/out', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        lookupFn: async () => ['203.0.113.10'],
      }),
    ).rejects.toBeInstanceOf(SafeFetchError)
  })
})
