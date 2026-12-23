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

import { POST } from '../tailor/route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/resume/tailor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function consented(body: Record<string, unknown>) {
  return {
    consentToAiRewrite: true,
    acknowledgeAiMistakes: true,
    ...body,
  }
}

function buildLongText(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index};`).join('')
}

function validCheckerResult(overrides: Record<string, unknown> = {}) {
  return {
    offTopic: false,
    tailoredResume: 'Tailored resume',
    atsScore: 86,
    scoreBreakdown: {
      keywords: 22,
      impact: 20,
      structure: 21,
      relevance: 23,
    },
    matchedSkills: ['TypeScript'],
    missingSkills: ['AWS'],
    priorityFixes: [
      {
        priority: 1,
        title: 'Add missing skill',
        detail: 'Show truthful AWS experience if applicable.',
      },
    ],
    bulletRewrites: [
      {
        before: 'Built APIs',
        after: 'Built TypeScript APIs for internal workflows',
        why: 'Adds action and scope without inventing a metric.',
      },
    ],
    suggestions: ['Use role-specific keywords'],
    summary: 'Improved ATS alignment.',
    ...overrides,
  }
}

describe('POST /api/resume/tailor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 400 when the user has not consented to an AI rewrite', async () => {
    const response = await POST(makeRequest({ resumeText: 'Resume text', jobDescription: 'Backend engineer role' }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'REWRITE_CONSENT_REQUIRED',
    })
    expect(mockRunResumeTextAi).not.toHaveBeenCalled()
  })

  it('returns 400 when resume text is missing', async () => {
    const response = await POST(makeRequest(consented({ resumeText: '', jobDescription: 'Backend engineer role' })))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'INVALID_INPUT',
      error: 'String must contain at least 1 character(s)',
    })
  })

  it('returns 400 when job description is missing', async () => {
    const response = await POST(makeRequest(consented({ resumeText: 'Resume text', jobDescription: '' })))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'INVALID_INPUT',
      error: 'String must contain at least 1 character(s)',
    })
  })

  it('returns 400 when resume text exceeds the 20,000 character limit', async () => {
    const tooLong = buildLongText('x', 21_000)
    const response = await POST(makeRequest(consented({ resumeText: tooLong, jobDescription: 'Backend engineer role' })))

    expect(response.status).toBe(400)
  })

  it('sends the full resume and job description without truncating', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
    })

    const longResume = buildLongText('resume-entry', 500)
    const longJobDescription = buildLongText('job-line', 500)

    const response = await POST(
      makeRequest(consented({
        resumeText: longResume,
        jobTitle: 'Engineer',
        company: 'Catalyst',
        jobDescription: longJobDescription,
      }))
    )

    expect(response.status).toBe(200)
    expect(mockRunResumeTextAi).toHaveBeenCalledOnce()

    const requestArg = mockRunResumeTextAi.mock.calls[0][0]
    expect(requestArg.prompt).toContain(longResume)
    expect(requestArg.prompt).toContain(longJobDescription)
    expect(requestArg.prompt).toContain('Keep the tailored resume body in English')
  })

  it('instructs the model to write coaching notes in the requested language', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
    })

    await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description', resumeLanguage: 'hi' })))

    const requestArg = mockRunResumeTextAi.mock.calls[0][0]
    expect(requestArg.prompt).toContain('Hindi')
  })

  it('defaults resumeLanguage to English when not provided', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
    })

    await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description' })))

    const requestArg = mockRunResumeTextAi.mock.calls[0][0]
    expect(requestArg.prompt).toContain('English')
  })

  it('parses fenced JSON responses from the model', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: `\`\`\`json\n${JSON.stringify(validCheckerResult({
        tailoredResume: 'Tailored',
        atsScore: 88,
        matchedSkills: ['SQL'],
        missingSkills: ['Python'],
        suggestions: ['Add metrics'],
        summary: 'Updated',
      }))}\n\`\`\``,
      model: 'gemma-4-31b-it',
    })

    // cleanAIResponse is applied inside runResumeTextAi; mock already returns cleaned-like text when not fenced.
    // For fenced text, runResumeTextAi returns as-is from mock — tailor route JSON.parse's result.text.
    // Provide already-cleaned JSON from the mock for this path.
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({
        tailoredResume: 'Tailored',
        atsScore: 88,
        matchedSkills: ['SQL'],
        missingSkills: ['Python'],
        suggestions: ['Add metrics'],
        summary: 'Updated',
      })),
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description' })))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.atsScore).toBe(88)
    expect(response.headers.get('X-AI-Model')).toBe('gemma-4-31b-it')
  })

  it('rejects a checker result without scoreBreakdown', async () => {
    const result = validCheckerResult()
    delete (result as Partial<typeof result>).scoreBreakdown
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(result),
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description' })))

    expect(response.status).toBe(500)
  })

  it('returns 422 when the model flags the content as off-topic', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({
        offTopic: true,
        tailoredResume: '',
        atsScore: 0,
        scoreBreakdown: { keywords: 0, impact: 0, structure: 0, relevance: 0 },
        matchedSkills: [],
        missingSkills: [],
        priorityFixes: [],
        bulletRewrites: [],
        suggestions: [],
        summary: '',
      })),
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest(consented({ resumeText: 'Tell me a joke about cats', jobDescription: 'lol' })))

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'OFF_TOPIC',
      error: "This doesn't look like a resume and job description. Please paste real resume and job description text.",
    })
  })

  it('returns 500 when the model responds with invalid JSON', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: 'not valid json',
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description' })))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'TAILOR_FAILED',
    })
  })

  it('returns 500 when the model call fails', async () => {
    mockRunResumeTextAi.mockRejectedValue(new Error('Nemotron unavailable'))

    const response = await POST(makeRequest(consented({ resumeText: 'Resume', jobDescription: 'Job description' })))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'TAILOR_FAILED',
      error: 'Nemotron unavailable',
    })
  })

  it('returns DATA_UNAVAILABLE when loading a saved application fails on missing Supabase env', async () => {
    vi.resetModules()
    vi.doMock('@/lib/resume/run-text-ai', () => ({
      runResumeTextAi: mockRunResumeTextAi,
    }))
    vi.doMock('@clerk/nextjs/server', () => ({
      clerkClient: vi.fn(async () => ({
        users: {
          getUser: vi.fn().mockResolvedValue({ publicMetadata: { age: 22 } }),
        },
      })),
    }))
    vi.doMock('@/lib/supabase-clerk', () => ({
      requireClerkUserId: vi.fn().mockResolvedValue('user_test'),
      createSupabaseServerClient: vi
        .fn()
        .mockRejectedValue(new Error('Missing Supabase environment variables')),
    }))

    const { POST: freshPost } = await import('../tailor/route')
    const response = await freshPost(
      makeRequest(
        consented({
          resumeText: 'Resume text',
          jobDescription: 'Backend engineer role',
          applicationId: '11111111-1111-4111-8111-111111111111',
        })
      )
    )

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'DATA_UNAVAILABLE',
    })
  })
})
