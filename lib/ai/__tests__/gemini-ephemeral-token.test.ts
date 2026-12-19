import { describe, expect, it, vi } from 'vitest'
import {
  createGeminiLiveEphemeralToken,
  liveWebsocketUrlForAuth,
} from '../gemini-ephemeral-token'

describe('createGeminiLiveEphemeralToken', () => {
  it('posts to auth_tokens with the server API key and returns the token name', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ name: 'auth_tokens/abc123' }),
    })

    const token = await createGeminiLiveEphemeralToken({
      apiKey: 'server-secret',
      uses: 3,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(token.name).toBe('auth_tokens/abc123')
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/auth_tokens',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-goog-api-key': 'server-secret' }),
      })
    )
    const body = JSON.parse((fetchImpl.mock.calls[0][1] as RequestInit).body as string)
    expect(body.uses).toBe(3)
    expect(body.expireTime).toEqual(expect.any(String))
  })

  it('builds the constrained websocket URL with access_token', () => {
    expect(liveWebsocketUrlForAuth('auth_tokens/abc123')).toContain('BidiGenerateContentConstrained')
    expect(liveWebsocketUrlForAuth('auth_tokens/abc123')).toContain(
      'access_token=auth_tokens%2Fabc123'
    )
  })
})
