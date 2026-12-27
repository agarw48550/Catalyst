import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  filterCoolModels,
  isModelCool,
  markModelCool,
  resetModelCooldowns,
} from '@/lib/ai/model-cooldown'

describe('model cooldown', () => {
  afterEach(() => {
    resetModelCooldowns()
    vi.useRealTimers()
  })

  it('skips a model marked cool and clears after the window', () => {
    vi.useFakeTimers()
    markModelCool('gemma-4-31b-it', 3 * 60 * 1000)
    expect(isModelCool('gemma-4-31b-it')).toBe(true)
    expect(filterCoolModels(['gemma-4-31b-it', 'gemma-4-26b-a4b-it'])).toEqual([
      'gemma-4-26b-a4b-it',
    ])

    vi.advanceTimersByTime(3 * 60 * 1000 + 1)
    expect(isModelCool('gemma-4-31b-it')).toBe(false)
    expect(filterCoolModels(['gemma-4-31b-it', 'gemma-4-26b-a4b-it'])).toEqual([
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it',
    ])
  })
})
