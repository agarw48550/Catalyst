import { GoogleGenerativeAI } from '@google/generative-ai'
import { config } from '@/config'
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
      const client = clients.get(keyType)!

      try {
        const generativeModel = client.getGenerativeModel({
          model,
          systemInstruction,
        })

        const generatePromise = generativeModel.generateContent({
          contents,
          generationConfig: {
            temperature: temperature ?? 0.7,
            maxOutputTokens: maxTokens ?? 2048,
          },
        } as any)
        const result = timeoutMs
          ? await Promise.race([
              generatePromise,
              new Promise<never>((_, reject) => {
                setTimeout(() => reject(Object.assign(new Error(`Model timeout after ${timeoutMs}ms`), { status: 504 })), timeoutMs)
              }),
            ])
          : await generatePromise

        const response = await result.response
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
        lastError = error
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
  })
}

/** Nemotron often needs 30–55s; keep above Gemma per-model budgets. */
const OPENROUTER_FALLBACK_TIMEOUT_MS = 55_000

/**
 * Fallback to OpenRouter Nemotron
 * Used when all Gemini keys/models are rate-limited
 */
async function callOpenRouter(request: GeminiRequest): Promise<GeminiResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY || config.optional.openrouter.apiKey
  if (!apiKey) throw new Error('OpenRouter API key not configured')

  const orModel = config.optional.openrouter.defaultModel
  const startTime = Date.now()
  // Honor an explicit (deadline-capped) timeout; only default to 55s when unspecified.
  const timeoutMs =
    request.timeoutMs != null && request.timeoutMs > 0
      ? request.timeoutMs
      : OPENROUTER_FALLBACK_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${config.optional.openrouter.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': config.app.url,
        'X-Title': 'Project Catalyst',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: orModel,
        messages: [
          ...(request.systemInstruction ? [{ role: 'system', content: request.systemInstruction }] : []),
          { role: 'user', content: request.prompt },
        ],
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens ?? 2048,
      }),
    })
  } catch (error: any) {
    clearTimeout(timer)
    if (error?.name === 'AbortError') {
      throw Object.assign(new Error(`OpenRouter timeout after ${timeoutMs}ms`), { status: 504 })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const errBody = await response.text()
    throw Object.assign(
      new Error(`OpenRouter error (${response.status}): ${errBody.slice(0, 300)}`),
      { status: response.status },
    )
  }

  const data = await response.json()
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

/**
 * Product text generation: try the two locked Gemma candidates, then OpenRouter Nemotron.
 * Skips models still in cooldown after a recent 503/timeout.
 */
export async function generateWithFallback(request: GeminiRequest): Promise<GeminiResponse> {
  const deadlineAt = request.deadlineAt
  const remainingForOpenRouter = () =>
    deadlineAt == null ? OPENROUTER_FALLBACK_TIMEOUT_MS : Math.max(0, deadlineAt - Date.now())

  try {
    return await generateGeminiOnly({
      ...request,
      modelCandidates: [...RESUME_MODEL_CANDIDATES],
      // Short per-model budget so two Gemma failures leave room for OpenRouter.
      timeoutMs: request.timeoutMs ?? 12_000,
      deadlineAt,
    })
  } catch (geminiError: any) {
    console.warn(`Gemini failed: ${geminiError.message?.slice(0, 150)}`)

    const left = remainingForOpenRouter()
    if (left < 15_000) {
      const { AI_PROVIDERS_BUSY_MESSAGE } = await import('@/lib/api/ai-busy')
      throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
    }

    try {
      console.log('⚡ Falling back to OpenRouter...')
      const preferred =
        request.timeoutMs != null && request.timeoutMs > 0
          ? request.timeoutMs
          : OPENROUTER_FALLBACK_TIMEOUT_MS
      return await callOpenRouter({
        ...request,
        // Never force a 55s floor when the wall deadline has less remaining.
        timeoutMs: Math.min(preferred, left),
      })
    } catch (orError: any) {
      console.warn(`OpenRouter failed: ${orError.message?.slice(0, 150)}`)
      if (shouldCoolModel(orError)) {
        markModelCool(`openrouter/${config.optional.openrouter.defaultModel}`)
      }
      const { AI_PROVIDERS_BUSY_MESSAGE } = await import('@/lib/api/ai-busy')
      throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
    }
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
