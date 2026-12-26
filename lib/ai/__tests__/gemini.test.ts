import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markModelCool, resetModelCooldowns } from '@/lib/ai/model-cooldown'

const { mockGenerateContent, mockGetGenerativeModel, mockLogApiCall } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
  mockGetGenerativeModel: vi.fn(),
  mockLogApiCall: vi.fn(),
}))

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel = mockGetGenerativeModel
  },
}))

vi.mock('@/lib/logger', () => ({
  logApiCall: mockLogApiCall,
}))

import * as gemini from '../gemini'

describe('Gemma to OpenRouter fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetModelCooldowns()
    vi.stubEnv('GEMINI_API_KEY', 'google-key')
    vi.stubEnv('OPENROUTER_API_KEY', 'openrouter-key')
    vi.stubEnv('DEEPSEEK_API_KEY', 'deepseek-key-that-must-not-be-used')
    mockGetGenerativeModel.mockReturnValue({ generateContent: mockGenerateContent })
    mockGenerateContent.mockRejectedValue(Object.assign(new Error('429 quota exhausted'), { status: 429 }))
  })

  it('only exposes the two locked Gemma candidates', () => {
    expect(gemini.RESUME_MODEL_CANDIDATES).toEqual([
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it',
    ])
  })

  it('uses Nemotron on OpenRouter after both Gemma candidates fail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Nemotron response' } }],
        usage: { total_tokens: 17 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )))

    const generateWithFallback = (gemini as typeof gemini & {
      generateWithFallback: (request: gemini.GeminiRequest) => Promise<gemini.GeminiResponse>
    }).generateWithFallback
    const result = await generateWithFallback({ prompt: 'Help me' })

    expect(mockGetGenerativeModel.mock.calls.map(([options]) => options.model)).toEqual([
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it',
    ])
    expect(fetch).toHaveBeenCalledOnce()
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toContain('openrouter.ai')
    expect(String(url)).not.toContain('deepseek')
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: 'nvidia/nemotron-3.5-super-vl:free',
    })
    expect(result).toMatchObject({
      text: 'Nemotron response',
      model: 'openrouter/nvidia/nemotron-3.5-super-vl:free',
      keyUsed: 'openrouter',
      fallbackUsed: true,
    })
  })

  it('does not call DeepSeek when OpenRouter also fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => Promise.resolve(new Response('unavailable', { status: 503 }))),
    )

    const smartGenerate = gemini.smartGenerate
    await expect(smartGenerate({ prompt: 'Help me' })).rejects.toThrow(
      /AI_PROVIDERS_BUSY|All AI providers exhausted/
    )

    // Primary free model + one Lightning retry on 5xx — never DeepSeek.
    expect(fetch).toHaveBeenCalledTimes(2)
    for (const [url] of vi.mocked(fetch).mock.calls) {
      expect(String(url)).toContain('openrouter.ai')
      expect(String(url)).not.toContain('deepseek')
    }
  })

  it('skips a Gemma model still cool after a prior 503 and goes to OpenRouter', async () => {
    mockGenerateContent.mockRejectedValue(Object.assign(new Error('503 unavailable'), { status: 503 }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Nemotron after cool skip' } }],
              usage: { total_tokens: 9 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      ),
    )

    const generateWithFallback = gemini.generateWithFallback
    await generateWithFallback({ prompt: 'first', timeoutMs: 50 })
    mockGenerateContent.mockClear()
    vi.mocked(fetch).mockClear()

    const second = await generateWithFallback({ prompt: 'second', timeoutMs: 50 })
    expect(mockGenerateContent).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledOnce()
    expect(second.text).toBe('Nemotron after cool skip')
  })

  it('retries the next free OpenRouter model once after a 502', async () => {
    mockGenerateContent.mockRejectedValue(Object.assign(new Error('503 unavailable'), { status: 503 }))
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Lightning rescue' } }],
            usage: { total_tokens: 4 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    const result = await gemini.generateWithFallback({
      prompt: 'Help me',
      timeoutMs: 50,
      deadlineAt: Date.now() + 60_000,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      model: 'nvidia/nemotron-3.5-super-vl:free',
    })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      model: 'nvidia/nemotron-3.5-lightning:free',
    })
    expect(result.text).toBe('Lightning rescue')
  })

  it('returns AI_BUSY by the wall deadline when the provider hangs', async () => {
    vi.useFakeTimers()
    try {
      mockGenerateContent.mockImplementation(() => new Promise(() => {}))
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(() => new Promise(() => {})),
      )

      const deadlineAt = Date.now() + 1_000
      const pending = gemini.generateWithFallback({
        prompt: 'Help me',
        timeoutMs: 50_000,
        deadlineAt,
      })

      const expectation = expect(pending).rejects.toThrow(
        /AI_PROVIDERS_BUSY|All AI providers exhausted/,
      )
      await vi.advanceTimersByTimeAsync(1_050)
      await expectation
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives the final OpenRouter attempt the remaining deadline minus margin', () => {
    const now = Date.now()
    expect(
      gemini.openRouterAttemptTimeoutMs({
        deadlineAt: now + 100_000,
        now,
      }),
    ).toBe(100_000 - gemini.OPENROUTER_DEADLINE_MARGIN_MS)

    expect(
      gemini.openRouterAttemptTimeoutMs({
        deadlineAt: now + 140_000,
        preferredMs: 55_000,
        now,
      }),
    ).toBe(140_000 - gemini.OPENROUTER_DEADLINE_MARGIN_MS)
  })

  it('does not abort OpenRouter at 55s when more deadline remains', async () => {
    vi.useFakeTimers()
    try {
      markModelCool('gemma-4-31b-it')
      markModelCool('gemma-4-26b-a4b-it')

      let abortedBeforeDeadline = false
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((_url: unknown, init?: RequestInit) => {
          const signal = init?.signal
          return new Promise((_resolve, reject) => {
            const check55 = setTimeout(() => {
              if (signal?.aborted) abortedBeforeDeadline = true
            }, 55_000)
            signal?.addEventListener(
              'abort',
              () => {
                clearTimeout(check55)
                reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
              },
              { once: true },
            )
          })
        }),
      )

      const deadlineAt = Date.now() + 100_000
      const pending = gemini.generateWithFallback({
        prompt: 'Help me',
        deadlineAt,
      })
      const expectation = expect(pending).rejects.toThrow(
        /AI_PROVIDERS_BUSY|All AI providers exhausted/,
      )

      await vi.advanceTimersByTimeAsync(55_000)
      expect(abortedBeforeDeadline).toBe(false)
      expect(mockGenerateContent).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(45_000)
      await expectation
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('resume deadline constants', () => {
  afterEach(() => {
    vi.resetModules()
  })

  it('keeps sync tailor above free-model latency and client above server', async () => {
    const deadlines = await import('@/lib/resume/run-text-ai')
    const client = await import('@/lib/resume/fetch-timeout')
    expect(deadlines.RESUME_TAILOR_SYNC_DEADLINE_MS).toBe(140_000)
    expect(deadlines.RESUME_REVIEW_DEADLINE_MS).toBe(100_000)
    expect(client.TAILOR_TIMEOUT_MS).toBeGreaterThan(deadlines.RESUME_TAILOR_SYNC_DEADLINE_MS)
    expect(client.REVIEW_TIMEOUT_MS).toBeGreaterThan(deadlines.RESUME_REVIEW_DEADLINE_MS)
  })
})
