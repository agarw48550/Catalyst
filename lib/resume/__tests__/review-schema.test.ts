import { describe, expect, it } from 'vitest'
import { resumeReviewResultSchema } from '../review-schema'
import { buildResumeVisualMetrics } from '../visual-metrics'

describe('resume review schema', () => {
  it('rejects a payload that includes a full rewritten resume field requirement by omitting rewrite keys', () => {
    const parsed = resumeReviewResultSchema.safeParse({
      offTopic: false,
      summary: 'Looks clear',
      lookNotes: ['Add more space between sections'],
      lengthNotes: ['Aim for one page'],
      wordingNotes: ['Start bullets with verbs'],
      missingFromJob: ['Figma'],
      priorityFixes: [{ priority: 1, title: 'Shorten', detail: 'Cut older school details' }],
      suggestions: ['Use one column'],
      tailoredResume: 'should not be required',
    })
    expect(parsed.success).toBe(true)
    expect(parsed.success && 'tailoredResume' in parsed.data).toBe(false)
  })
})

describe('visual metrics', () => {
  it('flags a two-page student resume as too long', () => {
    const metrics = buildResumeVisualMetrics({ resumeText: 'word '.repeat(80), pageCount: 2 })
    expect(metrics.tooLong).toBe(true)
    expect(metrics.lengthNote).toMatch(/2 pages/)
  })
})
