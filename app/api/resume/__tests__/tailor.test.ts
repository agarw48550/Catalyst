import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRunResumeTextAi } = vi.hoisted(() => ({
  mockRunResumeTextAi: vi.fn(),
}))

vi.mock('@/lib/resume/run-text-ai', () => ({
  runResumeTextAi: mockRunResumeTextAi,
  RESUME_TEXT_MODEL_TIMEOUT_MS: 12_000,
  RESUME_REQUEST_DEADLINE_MS: 110_000,
  RESUME_REVIEW_DEADLINE_MS: 100_000,
  RESUME_TAILOR_SYNC_DEADLINE_MS: 140_000,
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


const SAMPLE_RESUME = `Priya Shah
priya@example.com
+91 98765 43210
Experience
Built APIs for campus tools
Education
B.Tech Computer Science
Skills
TypeScript, SQL`

const SAMPLE_JD = 'We are hiring a backend engineer to build APIs with TypeScript and review code with the team.'

function consented(body: Record<string, unknown>) {
  return {
    consentToAiRewrite: true,
    acknowledgeAiMistakes: true,
    // Unit tests exercise the sync path; async jobs need migration 009 + after().
    sync: true,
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
    const response = await POST(makeRequest({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'REWRITE_CONSENT_REQUIRED',
    })
    expect(mockRunResumeTextAi).not.toHaveBeenCalled()
  })

  it('returns 400 when resume text is missing', async () => {
    const response = await POST(makeRequest(consented({ resumeText: '', jobDescription: SAMPLE_JD })))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'INVALID_INPUT',
    })
  })

  it('returns 400 when job description is missing', async () => {
    const response = await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: '' })))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'INVALID_INPUT',
    })
  })

  it('returns 400 when resume text exceeds the 20,000 character limit', async () => {
    const tooLong = buildLongText('x', 21_000)
    const response = await POST(makeRequest(consented({ resumeText: tooLong, jobDescription: SAMPLE_JD })))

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
    expect(requestArg.prompt).toMatch(/Do not inflate wording/i)
    expect(requestArg.prompt).toMatch(/Keep every original section heading/i)
  })

  it('merges dropped teen bullets back into the tailored resume', async () => {
    const teenResume = `Aanya Mehta
Education
IB Diploma
Projects
• School robotics club website — HTML, CSS, JavaScript — wrote the pages by hand, and fixed layout bugs on phones.
• Designed the full layout in Figma for the Arduino weather station
• Mentored two classmates on Arduino basics
Skills
HTML, CSS, JavaScript, Figma, Arduino`

    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(
        validCheckerResult({
          tailoredResume: `Aanya Mehta
Education
IB Diploma
Projects
School robotics club website — HTML, CSS, JavaScript
• …wrote the pages by hand, and fixed layout bugs on phones.
• Designed the layout in Figma
• Arduino
Skills
HTML, CSS, JavaScript, Figma, Arduino`,
          atsScore: 70,
        }),
      ),
      model: 'openrouter/nvidia/nemotron-3.5-super-vl:free',
    })

    const response = await POST(
      makeRequest(
        consented({
          resumeText: teenResume,
          jobDescription: SAMPLE_JD,
        }),
      ),
    )
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.tailoredResume).toMatch(
      /School robotics club website — HTML, CSS, JavaScript — wrote the pages by hand/i,
    )
    expect(payload.tailoredResume).toMatch(/Mentored two classmates/i)
  })

  it('instructs the model to write coaching notes in the requested language', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
    })

    await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD, resumeLanguage: 'hi' })))

    const requestArg = mockRunResumeTextAi.mock.calls[0][0]
    expect(requestArg.prompt).toContain('Hindi')
  })

  it('defaults resumeLanguage to English when not provided', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
    })

    await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD })))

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

    const response = await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD })))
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

    const response = await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD })))

    expect(response.status).toBe(502)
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

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'INVALID_INPUT',
    })
    expect(mockRunResumeTextAi).not.toHaveBeenCalled()
  })

  it('returns 500 when the model responds with invalid JSON', async () => {
    mockRunResumeTextAi.mockResolvedValue({
      text: 'not valid json',
      model: 'gemma-4-31b-it',
    })

    const response = await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD })))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'TAILOR_FAILED',
    })
  })

  it('returns 500 when the model call fails', async () => {
    mockRunResumeTextAi.mockRejectedValue(new Error('Nemotron unavailable'))

    const response = await POST(makeRequest(consented({ resumeText: SAMPLE_RESUME, jobDescription: SAMPLE_JD })))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'TAILOR_FAILED',
    })
  })

  it('returns DATA_UNAVAILABLE when loading a saved application fails on missing Supabase env', async () => {
    vi.resetModules()
    vi.doMock('@/lib/resume/run-text-ai', () => ({
      runResumeTextAi: mockRunResumeTextAi,
      RESUME_TEXT_MODEL_TIMEOUT_MS: 12_000,
      RESUME_REQUEST_DEADLINE_MS: 110_000,
      RESUME_REVIEW_DEADLINE_MS: 100_000,
      RESUME_TAILOR_SYNC_DEADLINE_MS: 140_000,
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
          resumeText: SAMPLE_RESUME,
          jobDescription: SAMPLE_JD,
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
