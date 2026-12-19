import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/ai', () => ({
  executeAITask: vi.fn(),
}))

import { executeAITask } from '@/lib/ai'
import { POST } from '../route'

describe('POST /api/jobs/advice', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('returns JOB_ADVICE_FAILED when the model exceeds the server timeout', async () => {
    vi.useFakeTimers()
    vi.mocked(executeAITask).mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                text: 'late advice',
                model: 'test',
                fallbackUsed: false,
                keyUsed: 'test',
              }),
            30_000
          )
        })
    )

    const request = new Request('http://localhost/api/jobs/advice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        job: {
          title: 'Engineer',
          company: 'Acme',
          description: 'Build APIs',
        },
      }),
    })

    const responsePromise = POST(request)
    await vi.advanceTimersByTimeAsync(25_500)
    const response = await responsePromise
    const payload = await response.json()

    expect(response.status).toBe(503)
    expect(payload.errorCode).toBe('JOB_ADVICE_FAILED')
  })
})