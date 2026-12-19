import { beforeEach, describe, expect, it, vi } from 'vitest'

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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 })))

    const smartGenerate = gemini.smartGenerate
    await expect(smartGenerate({ prompt: 'Help me' })).rejects.toThrow(
      'All AI providers exhausted (Gemini, OpenRouter)'
    )

    expect(fetch).toHaveBeenCalledOnce()
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain('openrouter.ai')
  })
})
