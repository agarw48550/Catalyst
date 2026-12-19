import { describe, expect, it } from 'vitest'
import { SAVED_JOB_IDLE_DAYS, isSavedJobActive, savedJobCutoff } from '../saved-jobs'

describe('saved job idle expiry', () => {
  it('keeps a job opened within 60 days and drops one left unused longer', () => {
    const now = new Date('2026-12-19T00:00:00.000Z')
    const recent = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString()
    const stale = new Date(now.getTime() - (SAVED_JOB_IDLE_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString()

    expect(isSavedJobActive(recent, now)).toBe(true)
    expect(isSavedJobActive(stale, now)).toBe(false)
    expect(savedJobCutoff(now).toISOString()).toBe('2026-10-20T00:00:00.000Z')
  })
})
