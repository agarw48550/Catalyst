import { describe, expect, it } from 'vitest'
import {
  defaultOnboardingGoal,
  isOnboardingDone,
  onboardingDestination,
} from '../goals'

describe('onboarding goals', () => {
  it('defaults under-18 to reach_out', () => {
    expect(defaultOnboardingGoal(16)).toBe('reach_out')
    expect(defaultOnboardingGoal(22)).toBe('internship')
  })

  it('routes goals to the first useful surface', () => {
    expect(onboardingDestination('reach_out')).toMatchObject({
      href: '/dashboard/find',
      resultMode: 'reach_out',
    })
    expect(onboardingDestination('resume').href).toBe('/dashboard/resume')
    expect(onboardingDestination('job').kind).toBe('job')
  })

  it('treats completed or skipped as done', () => {
    expect(isOnboardingDone(null)).toBe(false)
    expect(isOnboardingDone({ completed_at: null, skipped_at: null })).toBe(false)
    expect(isOnboardingDone({ completed_at: '2026-01-01T00:00:00.000Z' })).toBe(true)
    expect(isOnboardingDone({ skipped_at: '2026-01-01T00:00:00.000Z' })).toBe(true)
  })
})
