import { describe, expect, it } from 'vitest'
import {
  countDueFollowUps,
  defaultFollowUpAt,
  isFollowUpDue,
  jobStatusSuggestsFollowUp,
  outreachStatusSuggestsFollowUp,
} from '../status'

describe('tracker follow-up helpers', () => {
  it('suggests follow-up for Applied and Sent only', () => {
    expect(jobStatusSuggestsFollowUp('applied')).toBe(true)
    expect(jobStatusSuggestsFollowUp('saved')).toBe(false)
    expect(outreachStatusSuggestsFollowUp('sent')).toBe(true)
    expect(outreachStatusSuggestsFollowUp('draft')).toBe(false)
  })

  it('marks due when follow_up_at is in the past', () => {
    const now = new Date('2026-12-24T12:00:00.000Z')
    expect(isFollowUpDue('2026-12-20T12:00:00.000Z', now)).toBe(true)
    expect(isFollowUpDue('2026-12-30T12:00:00.000Z', now)).toBe(false)
    expect(isFollowUpDue(null, now)).toBe(false)
  })

  it('defaults follow-up to +7 days UTC noon', () => {
    expect(defaultFollowUpAt(new Date('2026-12-24T08:15:00.000Z'))).toBe(
      '2026-12-31T12:00:00.000Z',
    )
  })

  it('counts due follow-ups across rows', () => {
    const now = new Date('2026-12-24T12:00:00.000Z')
    expect(
      countDueFollowUps(
        [
          { follow_up_at: '2026-12-20T12:00:00.000Z' },
          { follow_up_at: '2026-12-30T12:00:00.000Z' },
          { follow_up_at: null },
        ],
        now,
      ),
    ).toBe(1)
  })
})
