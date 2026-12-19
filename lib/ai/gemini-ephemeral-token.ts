/**
 * Mint a short-lived Gemini Live auth token so browsers never receive GEMINI_API_KEY.
 * @see https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens
 */

export const GEMINI_LIVE_CONSTRAINED_WEBSOCKET_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained'

export interface EphemeralLiveToken {
  name: string
  expireTime?: string
  newSessionExpireTime?: string
}

export async function createGeminiLiveEphemeralToken(params: {
  apiKey: string
  uses?: number
  expireMinutes?: number
  newSessionExpireMinutes?: number
  fetchImpl?: typeof fetch
}): Promise<EphemeralLiveToken> {
  const {
    apiKey,
    uses = 5,
    expireMinutes = 30,
    newSessionExpireMinutes = 5,
    fetchImpl = fetch,
  } = params

  const now = Date.now()
  const expireTime = new Date(now + expireMinutes * 60_000).toISOString()
  const newSessionExpireTime = new Date(now + newSessionExpireMinutes * 60_000).toISOString()

  const response = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      uses,
      expireTime,
      newSessionExpireTime,
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(
      `Failed to mint Gemini Live auth token (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`
    )
  }

  const payload = (await response.json()) as { name?: string; expireTime?: string; newSessionExpireTime?: string }
  if (!payload.name || typeof payload.name !== 'string') {
    throw new Error('Gemini Live auth token response missing name')
  }

  return {
    name: payload.name,
    expireTime: payload.expireTime,
    newSessionExpireTime: payload.newSessionExpireTime,
  }
}

export function liveWebsocketUrlForAuth(authToken: string, baseUrl = GEMINI_LIVE_CONSTRAINED_WEBSOCKET_URL): string {
  const url = new URL(baseUrl)
  url.searchParams.set('access_token', authToken)
  return url.toString()
}
