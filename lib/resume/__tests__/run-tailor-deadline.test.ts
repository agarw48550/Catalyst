import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRunResumeTextAi } = vi.hoisted(() => ({
  mockRunResumeTextAi: vi.fn(),
}))

vi.mock('@/lib/resume/run-text-ai', () => ({
  runResumeTextAi: mockRunResumeTextAi,
  RESUME_TEXT_MODEL_TIMEOUT_MS: 12_000,
  RESUME_REQUEST_DEADLINE_MS: 100_000,
  RESUME_REVIEW_DEADLINE_MS: 100_000,
  RESUME_TAILOR_SYNC_DEADLINE_MS: 140_000,
}))

import { runTailorPipeline } from '@/lib/resume/run-tailor'

const baseInput = {
  resumeText: `Priya Shah
priya@example.com
Experience
Built APIs for campus tools
Education
B.Tech Computer Science
Skills
TypeScript, SQL`,
  jobTitle: 'Engineer',
  company: 'Catalyst',
  jobDescription: 'We are hiring a backend engineer to build APIs with TypeScript and review code with the team.',
  resumeLanguage: 'en',
  age: 22,
}

describe('runTailorPipeline deadline', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns AI_BUSY instead of starting a format retry when little time remains', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify({ offTopic: false, summary: 'broken' }),
      model: 'openrouter/nvidia/nemotron-3.5-super-vl:free',
    })

    const result = await runTailorPipeline({
      ...baseInput,
      deadlineAt: Date.now() + 10_000,
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('AI_BUSY')
    expect(mockRunResumeTextAi).toHaveBeenCalledTimes(1)
  })
})
