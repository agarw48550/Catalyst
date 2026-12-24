import { describe, expect, it } from 'vitest'
import { parseJsonBody } from '@/lib/api/parse-json-body'

describe('parseJsonBody', () => {
  it('returns parsed JSON for a valid body', async () => {
    const result = await parseJsonBody(
      new Request('http://localhost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"ok":true}',
      }),
    )
    expect(result).toEqual({ ok: true, value: { ok: true } })
  })

  it('returns a 400 response for malformed JSON', async () => {
    const result = await parseJsonBody(
      new Request('http://localhost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-json',
      }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(400)
    const payload = await result.response.json()
    expect(payload.errorCode).toBe('INVALID_INPUT')
  })
})
