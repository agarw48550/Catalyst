import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRunResumeTextAi } = vi.hoisted(() => ({
  mockRunResumeTextAi: vi.fn(),
}))

vi.mock('@/lib/resume/run-text-ai', () => ({
  runResumeTextAi: mockRunResumeTextAi,
}))

vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: vi.fn(async () => ({
    users: {
      getUser: vi.fn().mockResolvedValue({ publicMetadata: { age: 22 } }),
    },
  })),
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
    mockRunResumeTextAi.mockResolvedValue({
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
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest({
      resumeText: `Priya Shah
priya@example.com
Graduate resume with projects and internships listed clearly.
Education
B.Des Interaction Design
Skills
Figma, research`,
      jobDescription: 'Design intern role using Figma and research for a Bengaluru studio team.',
      pageCount: 2,
    }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.lookNotes).toEqual(['Add more space'])
    expect(payload.metrics.pageCount).toBe(2)
    expect(payload.tailoredResume).toBeUndefined()
    expect(mockRunResumeTextAi.mock.calls[0][0].prompt).toContain('Do NOT rewrite')
    expect(mockRunResumeTextAi.mock.calls[0][0].prompt).toContain('recent graduate')
    expect(mockRunResumeTextAi.mock.calls[0][0].prompt).not.toMatch(/kind resume coach for students/)
  })

  it('returns 400 for malformed JSON bodies', async () => {
    const response = await POST(
      new Request('http://localhost/api/resume/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-json',
      }),
    )
    const payload = await response.json()
    expect(response.status).toBe(400)
    expect(payload.errorCode).toBe('INVALID_INPUT')
    expect(mockRunResumeTextAi).not.toHaveBeenCalled()
  })
})
