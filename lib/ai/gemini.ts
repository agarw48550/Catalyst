import { GoogleGenerativeAI } from '@google/generative-ai'
import { config } from '@/config'
import {
  DeadlineExceededError,
  deadlineSignal,
  isDeadlineError,
  withDeadline,
} from '@/lib/ai/deadline'
import { filterCoolModels, isModelCool, markModelCool } from '@/lib/ai/model-cooldown'
import { logApiCall } from '@/lib/logger'

/**
 * Gemini AI Client with multi-key fallback support
 * Falls back to OpenRouter Nemotron when all Google candidates are exhausted
 */

// Lazy client initialization — reads process.env at call time, not module-load time
// Do NOT cache across invocations in serverless — env vars can differ between cold starts
function getClients(): Map<string, GoogleGenerativeAI> {
  const clients = new Map<string, GoogleGenerativeAI>()

  const primary = process.env.GEMINI_API_KEY
  const secondary = process.env.GEMINI_API_KEY_SECONDARY
  const tertiary = process.env.GEMINI_API_KEY_TERTIARY

  if (primary) clients.set('primary', new GoogleGenerativeAI(primary))
  if (secondary) clients.set('secondary', new GoogleGenerativeAI(secondary))
  if (tertiary) clients.set('tertiary', new GoogleGenerativeAI(tertiary))

  return clients
}

export type GeminiModel =
  | 'gemini-2.5-flash'
  | 'gemini-2.5-pro'
  | 'gemini-2.0-flash'
  | 'gemini-2.0-flash-lite'
  | 'gemma-4-31b-it'
  | 'gemma-4-26b-a4b-it'
  | 'text-embedding-004'

export interface GeminiRequest {
  prompt: string
  model?: GeminiModel
  temperature?: number
  maxTokens?: number
  systemInstruction?: string
  timeoutMs?: number
  /** Absolute epoch ms; fail fast with a retryable busy error when exceeded. */
  deadlineAt?: number
  /**
   * When true, OpenRouter may use `reasoning` only if it contains a JSON object.
   * Leave false for free-text so chain-of-thought never reaches users.
   */
  expectJson?: boolean
}

export interface GeminiResponse {
  text: string
  model: string
  tokensUsed?: number
  fallbackUsed: boolean
  keyUsed: string
  status?: number
  finishReason?: string | null
}

type GeminiContentPart = {
  text?: string
  inlineData?: {
    mimeType: string
    data: string
  }
}

type GeminiContents = Array<{
  role: 'user'
  parts: GeminiContentPart[]
}>

interface GeminiContentsRequest {
  contents: GeminiContents
  modelCandidates: GeminiModel[]
  temperature?: number
  maxTokens?: number
  systemInstruction?: string
  timeoutMs?: number
  /** Absolute epoch ms; skip remaining models and fail fast when exceeded. */
  deadlineAt?: number
}

export const RESUME_MODEL_CANDIDATES = [
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
] as const satisfies readonly GeminiModel[]

/**
 * Model fallback map: when a model fails, try these alternatives
 * Product text models: Gemma 31B → Gemma 26B
 */
const MODEL_FALLBACKS: Record<string, GeminiModel[]> = {
  'gemma-4-31b-it': ['gemma-4-26b-a4b-it'],
  'gemma-4-26b-a4b-it': ['gemma-4-31b-it'],
  'gemini-2.5-pro': ['gemini-2.5-flash', 'gemini-2.0-flash'],
  'gemini-2.5-flash': ['gemini-2.0-flash'],
  'gemini-2.0-flash': ['gemini-2.5-flash'],
}

function is429Error(error: any): boolean {
  const msg = error?.message || ''
  return error?.status === 429 || msg.includes('429') || msg.includes('Too Many Requests') || msg.includes('quota')
}

function shouldCoolModel(error: { status?: number; message?: string } | null): boolean {
  if (!error) return false
  const status = Number(error.status) || 0
  const msg = error.message || ''
  return (
    status === 503 ||
    status === 502 ||
    status === 500 ||
    status === 504 ||
    status === 429 ||
    /timeout/i.test(msg) ||
    is429Error(error)
  )
}

function getAvailableKeys(clients: Map<string, GoogleGenerativeAI>) {
  const availableKeys = config.gemini.fallbackOrder.filter((keyType) => clients.has(keyType))

  if (clients.size === 0 || availableKeys.length === 0) {
    console.error('No Gemini API keys found in environment. GEMINI_API_KEY:', process.env.GEMINI_API_KEY ? 'SET' : 'MISSING')
    throw new Error('No Gemini API keys configured. Please set GEMINI_API_KEY in your environment variables.')
  }

  return availableKeys
}

async function generateContentWithCandidates({
  contents,
  modelCandidates,
  temperature,
  maxTokens,
  systemInstruction,
  timeoutMs,
  deadlineAt,
}: GeminiContentsRequest): Promise<GeminiResponse> {
  if (modelCandidates.length === 0) {
    throw new Error('At least one Gemini model candidate is required.')
  }

  const startTime = Date.now()
  const clients = getClients()
  const availableKeys = getAvailableKeys(clients)
  const requestedModel = modelCandidates[0]
  const liveCandidates = filterCoolModels(modelCandidates)

  if (liveCandidates.length === 0) {
    throw Object.assign(
      new Error(`All Gemini models are cooling down after recent failures. Last model: ${requestedModel}`),
      { status: 503 },
    )
  }

  let lastError: Error | null = null

  for (const model of liveCandidates) {
    if (deadlineAt != null && Date.now() >= deadlineAt) {
      throw Object.assign(new Error('Resume AI deadline exceeded before model attempt'), { status: 504 })
    }
    if (isModelCool(model)) continue

    for (const keyType of availableKeys) {
      if (deadlineAt != null && Date.now() >= deadlineAt) {
        throw new DeadlineExceededError('Resume AI deadline exceeded before key attempt')
      }
      const client = clients.get(keyType)!
      const attemptSignal = deadlineSignal({ deadlineAt, timeoutMs })
      let attemptId = 0
      const thisAttempt = ++attemptId
      let abandoned = false

      try {
        const generativeModel = client.getGenerativeModel({
          model,
          systemInstruction,
        })

        // Google SDK has no AbortSignal; race against deadline/timeout and ignore late results.
        const generatePromise = generativeModel.generateContent({
          contents,
          generationConfig: {
            temperature: temperature ?? 0.7,
            maxOutputTokens: maxTokens ?? 2048,
          },
        } as any).then(async (result) => {
          if (abandoned || attemptSignal.aborted) {
            throw Object.assign(new Error(`Model attempt abandoned after timeout`), { status: 504 })
          }
          const response = await result.response
          if (abandoned || attemptSignal.aborted) {
            throw Object.assign(new Error(`Model attempt abandoned after timeout`), { status: 504 })
          }
          return response
        })

        const abortPromise = new Promise<never>((_, reject) => {
          const onAbort = () => {
            abandoned = true
            reject(Object.assign(new Error(`Model timeout after ${timeoutMs ?? 'deadline'}ms`), { status: 504 }))
          }
          if (attemptSignal.aborted) {
            onAbort()
            return
          }
          attemptSignal.addEventListener('abort', onAbort, { once: true })
        })

        const response = await Promise.race([generatePromise, abortPromise])
        void thisAttempt
        const text = response.text()
        const finishReason = response.candidates?.[0]?.finishReason || (text?.trim() ? 'STOP' : 'EMPTY')
        const usedFallbackModel = model !== requestedModel

        if (usedFallbackModel) {
          console.log(`✓ Model fallback succeeded: ${requestedModel} → ${model} (key: ${keyType})`)
        }

        await logApiCall({
          service: 'gemini',
          endpoint: model,
          method: 'POST',
          statusCode: 200,
          responseTime: Date.now() - startTime,
          fallbackUsed: keyType !== 'primary' || usedFallbackModel,
        })

        return {
          text,
          model,
          tokensUsed: response.usageMetadata?.totalTokenCount,
          fallbackUsed: keyType !== 'primary' || usedFallbackModel,
          keyUsed: keyType,
          status: 200,
          finishReason,
        }
      } catch (error: any) {
        abandoned = true
        lastError = error
        if (isDeadlineError(error) || (deadlineAt != null && Date.now() >= deadlineAt)) {
          throw new DeadlineExceededError()
        }
        const isKeyInvalid = Boolean(error?.message?.includes('API key not valid'))
        if (isKeyInvalid) {
          console.error(`Gemini API error [${model}/${keyType}]: API key '${keyType}' is invalid — check GEMINI_API_KEY${keyType === 'primary' ? '' : `_${keyType.toUpperCase()}`} in your environment.`)
        } else {
          console.error(`Gemini API error [${model}/${keyType}]:`, error.message?.slice(0, 200))
        }

        await logApiCall({
          service: 'gemini',
          endpoint: model,
          method: 'POST',
          statusCode: error.status || 500,
          responseTime: Date.now() - startTime,
          error: error.message,
          fallbackUsed: keyType !== 'primary' || model !== requestedModel,
        })

        // Invalid keys: try next key for the same model.
        // 503 / 429 / model errors: abandon this model immediately (do not burn more keys).
        if (isKeyInvalid) {
          console.log(`Trying next API key for ${model}...`)
          continue
        }

        if (shouldCoolModel(error)) {
          markModelCool(model)
          console.log(`❄ ${model} marked cool after ${error?.status || 'error'} — skipping for a few minutes`)
        }

        const status = Number(error?.status) || 0
        const unavailable =
          status === 503 || status === 502 || status === 500 || status === 504 || is429Error(error)
        console.log(
          `⚠ ${model} failed (${unavailable ? `status ${status || '429'}` : 'error'}) — switching to next model...`,
        )
        break
      }
    }
  }

  throw new Error(`All Gemini API keys failed. Last error: ${lastError?.message || 'Unknown error'}`)
}

/**
 * Generate content using Gemini with automatic key + model fallback
 * On 429 rate limit errors, automatically falls back to a cheaper/available model
 */
export async function generateContent(
  request: GeminiRequest
): Promise<GeminiResponse> {
  const requestedModel = request.model || config.gemini.defaultModel as GeminiModel
  const modelsToTry: GeminiModel[] = [requestedModel, ...(MODEL_FALLBACKS[requestedModel] || [])]
  return generateContentWithCandidates({
    contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
    modelCandidates: modelsToTry,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
    systemInstruction: request.systemInstruction,
    timeoutMs: request.timeoutMs,
    deadlineAt: request.deadlineAt,
  })
}

/**
 * Leave a small margin so the AbortSignal fires slightly before the outer
 * withDeadline wall, avoiding races at the exact deadline.
 */
export const OPENROUTER_DEADLINE_MARGIN_MS = 2_000

/** Soft default when no wall deadline is set (tests / non-resume callers). */
const OPENROUTER_DEFAULT_TIMEOUT_MS = 120_000

/** Free OpenRouter models for product text: primary then one retry on 502. */
export function openRouterFreeFallbackModels(): string[] {
  const primary: string = config.optional.openrouter.defaultModel
  const lightning: string = config.optional.openrouter.lightningModel
  return lightning && lightning !== primary ? [primary, lightning] : [primary]
}

/**
 * Timeout for a final OpenRouter attempt: all remaining wall time minus margin.
 * No fixed 55s cap — free-model tailor often needs 90–140s.
 */
export function openRouterAttemptTimeoutMs(opts: {
  deadlineAt?: number
  preferredMs?: number
  now?: number
}): number {
  const now = opts.now ?? Date.now()
  if (opts.deadlineAt != null) {
    return Math.max(0, opts.deadlineAt - now - OPENROUTER_DEADLINE_MARGIN_MS)
  }
  if (opts.preferredMs != null && opts.preferredMs > 0) return opts.preferredMs
  return OPENROUTER_DEFAULT_TIMEOUT_MS
}

/**
 * Fallback to OpenRouter free models (Super-VL, then Lightning on 502).
 * Used when all Gemini keys/models are rate-limited.
 */
async function callOpenRouter(
  request: GeminiRequest & { modelOverride?: string },
): Promise<GeminiResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY || config.optional.openrouter.apiKey
  if (!apiKey) throw new Error('OpenRouter API key not configured')

  const orModel = request.modelOverride || config.optional.openrouter.defaultModel
  const startTime = Date.now()
  // Use the full remaining wall budget (minus margin). Do not inherit Gemma's 12s.
  const timeoutMs = openRouterAttemptTimeoutMs({
    deadlineAt: request.deadlineAt,
    preferredMs: request.timeoutMs,
  })
  if (request.deadlineAt != null && timeoutMs < 5_000) {
    throw new DeadlineExceededError('Resume AI deadline exceeded before OpenRouter')
  }

  const signal = deadlineSignal({
    deadlineAt: request.deadlineAt,
    timeoutMs,
  })

  let response: Response
  try {
    response = await fetch(`${config.optional.openrouter.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': config.app.url,
        'X-Title': 'Project Catalyst',
      },
      signal,
      body: JSON.stringify({
        model: orModel,
        messages: [
          ...(request.systemInstruction
            ? [{ role: 'system', content: request.systemInstruction }]
            : []),
          { role: 'user', content: request.prompt },
        ],
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens ?? 2048,
        reasoning: { exclude: true },
      }),
    })
  } catch (error: any) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || signal.aborted) {
      throw Object.assign(new Error(`OpenRouter timeout after ${timeoutMs}ms`), { status: 504 })
    }
    throw error
  }

  const rawBody = await response.text()
  if (!response.ok) {
    throw Object.assign(
      new Error(`OpenRouter error (${response.status}): ${rawBody.slice(0, 300)}`),
      { status: response.status },
    )
  }

  let data: { choices?: Array<{ message?: unknown }>; usage?: { total_tokens?: number } } = {}
  try {
    data = JSON.parse(rawBody) as typeof data
  } catch {
    throw Object.assign(new Error(`OpenRouter returned non-JSON body`), { status: 502 })
  }
  const { extractOpenRouterText } = await import('@/lib/ai/openrouter')
  const text = extractOpenRouterText(data.choices?.[0]?.message, {
    allowReasoningJson: Boolean(request.expectJson),
  })
  if (!text.trim()) {
    throw Object.assign(new Error('OpenRouter returned empty content'), { status: 502 })
  }

  await logApiCall({
    service: 'openrouter',
    endpoint: orModel,
    method: 'POST',
    statusCode: 200,
    responseTime: Date.now() - startTime,
    fallbackUsed: true,
  })

  return {
    text,
    model: `openrouter/${orModel}`,
    tokensUsed: data.usage?.total_tokens,
    fallbackUsed: true,
    keyUsed: 'openrouter',
  }
}

async function callOpenRouterWithFreeFallback(request: GeminiRequest): Promise<GeminiResponse> {
  const models = openRouterFreeFallbackModels().filter((model) => !isModelCool(`openrouter/${model}`))
  if (models.length === 0) {
    throw Object.assign(new Error('All OpenRouter free models are cooling down'), { status: 503 })
  }

  let lastError: any = null
  for (let i = 0; i < models.length; i += 1) {
    const model = models[i]
    if (request.deadlineAt != null && Date.now() >= request.deadlineAt) {
      throw new DeadlineExceededError()
    }
    try {
      console.log(`⚡ Falling back to OpenRouter (${model})...`)
      return await callOpenRouter({ ...request, modelOverride: model })
    } catch (orError: any) {
      lastError = orError
      console.warn(`OpenRouter ${model} failed: ${orError.message?.slice(0, 150)}`)
      if (shouldCoolModel(orError)) {
        markModelCool(`openrouter/${model}`)
      }
      const status = Number(orError?.status) || 0
      const canRetry = (status === 502 || status === 503 || status === 500) && i < models.length - 1
      if (!canRetry) break
      console.log('⚡ Retrying with next free OpenRouter model…')
    }
  }
  throw lastError || Object.assign(new Error('OpenRouter failed'), { status: 502 })
}

async function fallbackToOpenRouter(request: GeminiRequest): Promise<GeminiResponse> {
  const deadlineAt = request.deadlineAt
  const timeoutMs = openRouterAttemptTimeoutMs({ deadlineAt })
  if (deadlineAt != null && timeoutMs < 15_000) {
    const { AI_PROVIDERS_BUSY_MESSAGE } = await import('@/lib/api/ai-busy')
    throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
  }
  try {
    return await callOpenRouterWithFreeFallback({
      ...request,
      // Full remaining wall budget (minus margin) — no fixed 55s cap.
      timeoutMs,
      deadlineAt,
    })
  } catch (orError: any) {
    if (isDeadlineError(orError)) throw orError
    console.warn(`OpenRouter failed: ${orError.message?.slice(0, 150)}`)
    const { AI_PROVIDERS_BUSY_MESSAGE } = await import('@/lib/api/ai-busy')
    throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
  }
}

/**
 * Product text generation: try the two locked Gemma candidates, then OpenRouter free models.
 * When every Gemma candidate is in 503 cooldown, skip straight to OpenRouter so the
 * whole remaining budget goes to the model that actually answers.
 * Bound by a single wall deadline that aborts in-flight work.
 */
export async function generateWithFallback(request: GeminiRequest): Promise<GeminiResponse> {
  const deadlineAt = request.deadlineAt
  const liveGemma = filterCoolModels([...RESUME_MODEL_CANDIDATES])

  const run = async (): Promise<GeminiResponse> => {
    if (liveGemma.length === 0) {
      console.log('❄ All Gemma models cool — going straight to OpenRouter')
      return fallbackToOpenRouter(request)
    }

    try {
      return await generateGeminiOnly({
        ...request,
        modelCandidates: liveGemma,
        // Short per-model budget so two Gemma failures leave room for OpenRouter.
        timeoutMs: request.timeoutMs ?? 12_000,
        deadlineAt,
      })
    } catch (geminiError: any) {
      if (isDeadlineError(geminiError)) throw geminiError
      console.warn(`Gemini failed: ${geminiError.message?.slice(0, 150)}`)
      return fallbackToOpenRouter(request)
    }
  }

  try {
    return await withDeadline(deadlineAt, run())
  } catch (error: unknown) {
    if (isDeadlineError(error)) {
      const { AI_PROVIDERS_BUSY_MESSAGE } = await import('@/lib/api/ai-busy')
      throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
    }
    throw error
  }
}

/**
 * Backward-compatible product text entry point.
 */
export async function smartGenerate(request: GeminiRequest): Promise<GeminiResponse> {
  return generateWithFallback(request)
}

export async function generateGeminiOnly(
  request: GeminiRequest & { modelCandidates: GeminiModel[] }
): Promise<GeminiResponse> {
  return generateContentWithCandidates({
    contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
    modelCandidates: request.modelCandidates,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
    systemInstruction: request.systemInstruction,
    timeoutMs: request.timeoutMs,
    deadlineAt: request.deadlineAt,
  })
}

export async function generateGeminiOnlyWithContents(
  request: GeminiContentsRequest
): Promise<GeminiResponse> {
  return generateContentWithCandidates(request)
}

/**
 * Generate embeddings for text using Gemini
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const startTime = Date.now()
  const clients = getClients()
  const availableKeys = config.gemini.fallbackOrder.filter((k) => clients.has(k))

  if (availableKeys.length === 0) {
    throw new Error('No Gemini API keys configured for embedding.')
  }

  let lastError: Error | null = null

  for (const keyType of availableKeys) {
    const client = clients.get(keyType)!

    try {
      const model = client.getGenerativeModel({ model: config.gemini.embeddingModel })
      const result = await model.embedContent(text)

      await logApiCall({
        service: 'gemini',
        endpoint: 'embedding',
        method: 'POST',
        statusCode: 200,
        responseTime: Date.now() - startTime,
        fallbackUsed: keyType !== 'primary',
      })

      return result.embedding.values
    } catch (error: any) {
      lastError = error
      console.error(`Gemini embedding error with ${keyType} key:`, error.message)

      await logApiCall({
        service: 'gemini',
        endpoint: 'embedding',
        method: 'POST',
        statusCode: error.status || 500,
        responseTime: Date.now() - startTime,
        error: error.message,
        fallbackUsed: keyType !== 'primary',
      })
    }
  }

  throw new Error(`All Gemini API keys failed for embedding. Last error: ${lastError?.message || 'Unknown error'}`)
}

/**
 * Stream content generation (for chat interfaces)
 */
export async function* streamContent(
  request: GeminiRequest
): AsyncGenerator<string, void, unknown> {
  const model = request.model || config.gemini.defaultModel as GeminiModel
  const clients = getClients()
  const availableKeys = config.gemini.fallbackOrder.filter((k) => clients.has(k))

  if (availableKeys.length === 0) {
    throw new Error('No Gemini API keys configured for streaming.')
  }

  let lastError: Error | null = null

  for (const keyType of availableKeys) {
    const client = clients.get(keyType)!

    try {
      const generativeModel = client.getGenerativeModel({
        model,
        systemInstruction: request.systemInstruction,
      })

      const result = await generativeModel.generateContentStream({
        contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
        generationConfig: {
          temperature: request.temperature ?? 0.7,
          maxOutputTokens: request.maxTokens ?? 2048,
        },
      })

      for await (const chunk of result.stream) {
        const text = chunk.text()
        yield text
      }

      return
    } catch (error: any) {
      lastError = error
      console.error(`Gemini stream error with ${keyType} key:`, error.message)
    }
  }

  throw new Error(`All Gemini API keys failed for streaming. Last error: ${lastError?.message || 'Unknown error'}`)
}

/**
 * Check API health and quota status
 */
export async function checkApiHealth(): Promise<{
  available: boolean
  keys: { type: string; status: 'ok' | 'error' }[]
}> {
  const keys: { type: string; status: 'ok' | 'error' }[] = []
  const clients = getClients()

  for (const keyType of config.gemini.fallbackOrder) {
    const client = clients.get(keyType)
    if (!client) {
      keys.push({ type: keyType, status: 'error' })
      continue
    }

    try {
      const model = client.getGenerativeModel({ model: config.gemini.flashModel as GeminiModel })
      await model.generateContent('test')
      keys.push({ type: keyType, status: 'ok' })
    } catch (error) {
      keys.push({ type: keyType, status: 'error' })
    }
  }

  return {
    available: keys.some((k) => k.status === 'ok'),
    keys,
  }
}
