import { describe, expect, it, vi } from 'vitest'
import { AI_PROVIDERS_BUSY_MESSAGE } from '@/lib/api/ai-busy'
import { logAndRespond } from '@/lib/api/route-errors'

describe('logAndRespond', () => {
  it('maps AI provider exhaustion to 503 AI_BUSY', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const response = logAndRespond(new Error(AI_PROVIDERS_BUSY_MESSAGE), {
      code: 'JOB_ADVICE_FAILED',
      fallback: 'Could not draft that email.',
    })
    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'AI_BUSY',
    })
    spy.mockRestore()
  })

  it('keeps generic 500 for unrelated failures', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const response = logAndRespond(new Error('boom'), {
      code: 'JOB_ADVICE_FAILED',
      fallback: 'Could not draft that email.',
    })
    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'JOB_ADVICE_FAILED',
      error: 'Could not draft that email.',
    })
    spy.mockRestore()
  })
})
