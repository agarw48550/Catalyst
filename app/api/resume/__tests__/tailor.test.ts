import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGenerateWithFallback } = vi.hoisted(() => ({
  mockGenerateWithFallback: vi.fn(),
}))

vi.mock('@/lib/ai/gemini', () => ({
  generateWithFallback: mockGenerateWithFallback,
}))

import { POST } from '../tailor/route'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/resume/tailor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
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

  it('returns 400 when resume text is missing', async () => {
    const response = await POST(makeRequest({ resumeText: '', jobDescription: 'Backend engineer role' }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'INVALID_INPUT',
      error: 'String must contain at least 1 character(s)',
    })
  })

  it('returns 400 when job description is missing', async () => {
    const response = await POST(makeRequest({ resumeText: 'Resume text', jobDescription: '' }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'INVALID_INPUT',
      error: 'String must contain at least 1 character(s)',
    })
  })

  it('returns 400 when resume text exceeds the 20,000 character limit', async () => {
    const tooLong = buildLongText('x', 21_000)
    const response = await POST(makeRequest({ resumeText: tooLong, jobDescription: 'Backend engineer role' }))

    expect(response.status).toBe(400)
  })

  it('sends the full resume and job description to Gemini without truncating', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const longResume = buildLongText('resume-entry', 500)
    const longJobDescription = buildLongText('job-line', 500)

    const response = await POST(
      makeRequest({
        resumeText: longResume,
        jobTitle: 'Engineer',
        company: 'Catalyst',
        jobDescription: longJobDescription,
      })
    )

    expect(response.status).toBe(200)
    expect(mockGenerateWithFallback).toHaveBeenCalledOnce()

    const requestArg = mockGenerateWithFallback.mock.calls[0][0]
    expect(requestArg.prompt).toContain(longResume)
    expect(requestArg.prompt).toContain(longJobDescription)
  })

  it('instructs the model to write in the requested resume language', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description', resumeLanguage: 'hi' }))

    const requestArg = mockGenerateWithFallback.mock.calls[0][0]
    expect(requestArg.prompt).toContain('Hindi')
  })

  it('defaults resumeLanguage to English when not provided', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(validCheckerResult({ tailoredResume: 'ok', atsScore: 90 })),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    const requestArg = mockGenerateWithFallback.mock.calls[0][0]
    expect(requestArg.prompt).toContain('English')
  })

  it('parses fenced JSON responses from Gemini', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: `\`\`\`json\n${JSON.stringify(validCheckerResult({
        tailoredResume: 'Tailored',
        atsScore: 88,
        matchedSkills: ['SQL'],
        missingSkills: ['Python'],
        suggestions: ['Add metrics'],
        summary: 'Updated',
      }))}\n\`\`\``,
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.atsScore).toBe(88)
    expect(response.headers.get('X-AI-Model')).toBe('gemma-4-31b-it')
    expect(response.headers.get('X-AI-Fallback')).toBe('false')
  })

  it('strips think blocks before parsing JSON', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: `<think>hidden reasoning</think>\n${JSON.stringify(validCheckerResult({
        tailoredResume: 'Tailored',
        atsScore: 77,
        matchedSkills: [],
        missingSkills: [],
        suggestions: ['Tighten bullets'],
        summary: 'Updated',
      }))}`,
      model: 'gemma-4-26b-a4b-it',
      fallbackUsed: true,
      keyUsed: 'secondary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.atsScore).toBe(77)
    expect(response.headers.get('X-AI-Model')).toBe('gemma-4-26b-a4b-it')
    expect(response.headers.get('X-AI-Fallback')).toBe('true')
  })

  it('extracts the JSON object when Gemini adds extra wrapper text', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: `Here is the result:\n${JSON.stringify(validCheckerResult({
        tailoredResume: 'Tailored',
        atsScore: 82,
        matchedSkills: ['React'],
        missingSkills: [],
        suggestions: [],
        summary: 'Updated',
      }))}\nThanks!`,
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.matchedSkills).toEqual(['React'])
  })

  it('rejects a checker result without scoreBreakdown', async () => {
    const result = validCheckerResult()
    delete (result as Partial<typeof result>).scoreBreakdown
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(result),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    expect(response.status).toBe(500)
  })

  it('rejects a checker result without priorityFixes', async () => {
    const result = validCheckerResult()
    delete (result as Partial<typeof result>).priorityFixes
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(result),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    expect(response.status).toBe(500)
  })

  it('rejects a checker result without bulletRewrites', async () => {
    const result = validCheckerResult()
    delete (result as Partial<typeof result>).bulletRewrites
    mockGenerateWithFallback.mockResolvedValue({
      text: JSON.stringify(result),
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    expect(response.status).toBe(500)
  })

  it('returns 422 when the model flags the content as off-topic', async () => {
    mockGenerateWithFallback.mockResolvedValue({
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
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Tell me a joke about cats', jobDescription: 'lol' }))

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'OFF_TOPIC',
      error: "This doesn't look like a resume and job description. Please paste real resume and job description text.",
    })
  })

  it('returns 500 when Gemini responds with invalid JSON', async () => {
    mockGenerateWithFallback.mockResolvedValue({
      text: 'not valid json',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'AI_INVALID_JSON',
      error: 'AI response was not valid JSON. Please try again with a shorter resume or job description.',
    })
  })

  it('returns 500 when the Gemini call fails', async () => {
    mockGenerateWithFallback.mockRejectedValue(new Error('Gemma unavailable'))

    const response = await POST(makeRequest({ resumeText: 'Resume', jobDescription: 'Job description' }))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'TAILOR_FAILED',
      error: 'Gemma unavailable',
    })
  })
})
