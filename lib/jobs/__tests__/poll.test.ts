import { describe, expect, it } from 'vitest'
import { jobPollSchema, pollToSearchQuery } from '../poll'

describe('job poll', () => {
  it('accepts a student internship poll', () => {
    const parsed = jobPollSchema.parse({
      kind: 'internship',
      field: 'product design',
      skills: 'Figma',
    })
    expect(pollToSearchQuery(parsed)).toMatch(/product design/)
    expect(pollToSearchQuery(parsed)).toMatch(/internship/)
    expect(parsed.experience).toBeUndefined()
    expect(parsed.startTiming).toBeUndefined()
  })

  it('rejects a short field', () => {
    expect(jobPollSchema.safeParse({ kind: 'job', field: 'a' }).success).toBe(false)
  })

  it('accepts reach_out result mode for company outreach searches', () => {
    const parsed = jobPollSchema.parse({
      kind: 'internship',
      field: 'software engineering',
      location: 'Singapore',
      resultMode: 'reach_out',
    })
    expect(parsed.resultMode).toBe('reach_out')
  })
})
