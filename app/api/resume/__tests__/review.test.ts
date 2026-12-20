import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockCallOpenRouter } = vi.hoisted(() => ({
  mockCallOpenRouter: vi.fn(),
}))

vi.mock('@/lib/ai/openrouter', () => ({
  callOpenRouter: mockCallOpenRouter,
  cleanAIResponse: (text: string) => text.replace(/```json|```/g, '').trim(),
  RESUME_VL_MODEL: 'nvidia/nemotron-3.5-super-vl:free',
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: vi.fn().mockResolvedValue('user_test'),
  createSupabaseServerClient: vi.fn(),
}))

import { POST } from '../review/route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/resume/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/resume/review', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns review notes and metrics without a rewritten resume', async () => {
    mockCallOpenRouter.mockResolvedValue({
      text: JSON.stringify({
        offTopic: false,
        summary: 'Looks clear',
        lookNotes: ['Add more space'],
        lengthNotes: ['Aim for one page'],
        wordingNotes: ['Start with verbs'],
        missingFromJob: ['Figma'],
        priorityFixes: [{ priority: 1, title: 'Shorten', detail: 'Cut older details' }],
        suggestions: ['Use one column'],
      }),
      model: 'nvidia/nemotron-3.5-super-vl:free',
    })

    const response = await POST(makeRequest({
      resumeText: 'Student resume with projects and internships listed clearly.',
      jobDescription: 'Design intern role using Figma and research.',
      pageCount: 2,
    }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.lookNotes).toEqual(['Add more space'])
    expect(payload.metrics.pageCount).toBe(2)
    expect(payload.tailoredResume).toBeUndefined()
    expect(mockCallOpenRouter.mock.calls[0][0].prompt).toContain('Do NOT rewrite')
  })
})
