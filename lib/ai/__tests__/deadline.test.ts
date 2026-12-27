import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeadlineExceededError, deadlineSignal, withDeadline } from '@/lib/ai/deadline'

describe('deadline helpers', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('rejects with DeadlineExceededError when the wall clock fires', async () => {
    vi.useFakeTimers()
    const pending = withDeadline(
      Date.now() + 500,
      new Promise(() => {
        /* never resolves */
      }),
    )
    const expectation = expect(pending).rejects.toBeInstanceOf(DeadlineExceededError)
    await vi.advanceTimersByTimeAsync(500)
    await expectation
  })

  it('aborts the signal when the deadline fires', async () => {
    vi.useFakeTimers()
    const signal = deadlineSignal({ deadlineAt: Date.now() + 200 })
    expect(signal.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(signal.aborted).toBe(true)
  })
})
