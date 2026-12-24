import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGenerateWithFallback } = vi.hoisted(() => ({
  mockGenerateWithFallback: vi.fn(),
}))

vi.mock('@/lib/ai/gemini', () => ({
  generateWithFallback: mockGenerateWithFallback,
}))

vi.mock('@/lib/ai/openrouter', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/openrouter')>('@/lib/ai/openrouter')
  return {
    ...actual,
    callOpenRouter: vi.fn(),
  }
})

import { runResumeTextAi } from '@/lib/resume/run-text-ai'
import { resumeReviewResultSchema } from '@/lib/resume/review-schema'
import { resumeCheckerResultSchema } from '@/lib/resume/checker-schema'

const nestedReviewReply = `Thinking about the resume…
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

const nestedTailorReply = `Drafting…
{
  "offTopic": false,
  "tailoredResume": "Aanya Mehta\\nSchool projects in React and Figma.",
  "atsScore": 78,
  "scoreBreakdown": { "keywords": 20, "impact": 18, "structure": 20, "relevance": 20 },
  "matchedSkills": ["React"],
  "missingSkills": ["TypeScript"],
  "priorityFixes": [
    {"priority": 1, "title": "Name React", "detail": "Put React in skills."},
    {"priority": 2, "title": "Add impact", "detail": "Quantify club size."}
  ],
  "bulletRewrites": [],
  "suggestions": ["Keep one page"],
  "summary": "Solid school resume for an intern role."
}`

describe('runResumeTextAi end-to-end extract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('review: extracts outermost review JSON from a nested reply (not priorityFixes item)', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: nestedReviewReply,
      model: 'openrouter/nvidia/nemotron',
      fallbackUsed: true,
      keyUsed: 'openrouter',
    })

    const result = await runResumeTextAi({
      prompt: 'review',
      maxTokens: 1024,
      prefer: (value) => resumeReviewResultSchema.safeParse(value).success,
    })

    const parsed = JSON.parse(result.text)
    expect(resumeReviewResultSchema.safeParse(parsed).success).toBe(true)
    expect(parsed.summary).toMatch(/Clear school projects/)
    expect(parsed).not.toMatchObject({
      priority: 2,
      title: 'Quantify club work',
    })
  })

  it('tailor: extracts outermost tailor JSON from a nested reply', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: nestedTailorReply,
      model: 'openrouter/nvidia/nemotron',
      fallbackUsed: true,
      keyUsed: 'openrouter',
    })

    const result = await runResumeTextAi({
      prompt: 'tailor',
      maxTokens: 2048,
      prefer: (value) => resumeCheckerResultSchema.safeParse(value).success,
    })

    const parsed = JSON.parse(result.text)
    expect(resumeCheckerResultSchema.safeParse(parsed).success).toBe(true)
    expect(parsed.tailoredResume).toContain('Aanya Mehta')
    expect(parsed).not.toMatchObject({
      priority: 2,
      title: 'Add impact',
    })
  })
})
