import { describe, expect, it } from 'vitest'
import { extractJsonObjectPreferring, extractLastJsonObject } from '@/lib/ai/extract-json'
import { resumeReviewResultSchema } from '@/lib/resume/review-schema'

describe('extractLastJsonObject', () => {
  it('reads the last top-level JSON object after Gemma reasoning text', () => {
    const text = `Let me think about the bullet.
{"suggestion":"partial"}
Final answer:
{"suggestion":"Built a school club site"}`
    expect(extractLastJsonObject(text)).toEqual({ suggestion: 'Built a school club site' })
  })

  it('reads fenced JSON', () => {
    expect(extractLastJsonObject('```json\n{"ok":true}\n```')).toEqual({ ok: true })
  })

  it('returns the outermost review object, not a nested priorityFixes item', () => {
    const text = `Here is the review:
{
  "offTopic": false,
  "summary": "Clear school projects; tighten the skills list.",
  "lookNotes": ["Use a single column"],
  "lengthNotes": ["Keep to one page"],
  "wordingNotes": ["Lead with verbs"],
  "missingFromJob": ["React"],
  "priorityFixes": [
    {"priority": 1, "title": "Add React coursework", "detail": "List the class project."},
    {"priority": 2, "title": "Quantify club work", "detail": "Mention member count."}
  ],
  "suggestions": ["Move education above experience"]
}`
    const parsed = extractLastJsonObject(text)
    expect(parsed).toMatchObject({
      offTopic: false,
      summary: expect.stringMatching(/Clear school projects/),
    })
    expect(parsed).not.toEqual({
      priority: 2,
      title: 'Quantify club work',
      detail: 'Mention member count.',
    })
    expect(resumeReviewResultSchema.safeParse(parsed).success).toBe(true)
  })

  it('prefers a schema-matching top-level object when several are present', () => {
    const text = `Scratch:
{"priority":1,"title":"x","detail":"y"}
Final:
{"offTopic":false,"summary":"ok","lookNotes":[],"lengthNotes":[],"wordingNotes":[],"missingFromJob":[],"priorityFixes":[],"suggestions":[]}`
    const parsed = extractJsonObjectPreferring(text, (value) => resumeReviewResultSchema.safeParse(value).success)
    expect(resumeReviewResultSchema.safeParse(parsed).success).toBe(true)
  })
})
