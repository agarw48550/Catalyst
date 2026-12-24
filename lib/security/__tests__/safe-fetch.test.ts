import { describe, expect, it, vi } from 'vitest'
import { SafeFetchError, safeFetch } from '../safe-fetch'

describe('safeFetch', () => {
  it('rejects loopback hosts before fetching', async () => {
    const fetchImpl = vi.fn()
    await expect(safeFetch('http://127.0.0.1/secret', { fetchImpl: fetchImpl as unknown as typeof fetch })).rejects.toBeInstanceOf(
      SafeFetchError,
    )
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
      safeFetch('https://example.com/out', { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(SafeFetchError)
  })
})
