import { config } from '@/config'
import { logApiCall } from '@/lib/logger'

export const RESUME_VL_MODEL = 'nvidia/nemotron-3.5-super-vl:free'
export const JOBS_LIGHTNING_MODEL = 'nvidia/nemotron-3.5-lightning:free'
/** Non-reasoning chat models for interview and other prose replies. */
export const OPENROUTER_CHAT_MODELS = ['google/gemini-2.5-flash', 'openai/gpt-4o-mini'] as const

export interface OpenRouterImagePart {
  mimeType: string
  data: string
}

export interface OpenRouterRequest {
  prompt: string
  model?: string
  temperature?: number
  maxTokens?: number
  systemInstruction?: string
  images?: OpenRouterImagePart[]
  jsonSchema?: Record<string, unknown>
  /** Ask reasoning models to put the answer in message.content. */
  excludeReasoning?: boolean
  /**
   * When content is empty, allow `reasoning` only if it contains a parseable JSON object.
   * Free-text callers must leave this false so chain-of-thought never reaches users.
   */
  allowReasoningJson?: boolean
  timeoutMs?: number
  /** Absolute epoch ms — abort the fetch when the wall deadline fires. */
  deadlineAt?: number
  signal?: AbortSignal
}

export interface OpenRouterResponse {
  text: string
  model: string
  status: number
  finishReason: string | null
  rawPreview: string
}

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

function partText(part: unknown): string {
  if (typeof part === 'string') return part
  if (!part || typeof part !== 'object') return ''
  const record = part as { text?: unknown; content?: unknown }
  if (typeof record.text === 'string') return record.text
  if (typeof record.content === 'string') return record.content
  return ''
}

/** True when `text` contains at least one outermost parseable JSON object. */
function containsJsonObject(text: string): boolean {
  const cleaned = cleanProseResponse(text)
  for (let start = 0; start < cleaned.length; start += 1) {
    if (cleaned[start] !== '{') continue
    let depth = 0
    let inString = false
    let escape = false
    for (let i = start; i < cleaned.length; i += 1) {
      const char = cleaned[i]
      if (inString) {
        if (escape) {
          escape = false
          continue
        }
        if (char === '\\') {
          escape = true
          continue
        }
        if (char === '"') inString = false
        continue
      }
      if (char === '"') {
        inString = true
        continue
      }
      if (char === '{') depth += 1
      else if (char === '}') {
        depth -= 1
        if (depth === 0) {
          try {
            JSON.parse(cleaned.slice(start, i + 1))
            return true
          } catch {
            break
          }
        }
        if (depth < 0) break
      }
    }
  }
  return false
}

function extractReasoningText(record: {
  reasoning?: unknown
  reasoning_content?: unknown
}): string {
  if (typeof record.reasoning === 'string' && record.reasoning.trim()) return record.reasoning
  if (Array.isArray(record.reasoning)) {
    const joined = record.reasoning.map(partText).join('')
    if (joined.trim()) return joined
  }
  if (record.reasoning && typeof record.reasoning === 'object') {
    const nested = record.reasoning as { text?: unknown; content?: unknown }
    if (typeof nested.text === 'string' && nested.text.trim()) return nested.text
    if (typeof nested.content === 'string' && nested.content.trim()) return nested.content
  }
  if (typeof record.reasoning_content === 'string' && record.reasoning_content.trim()) {
    return record.reasoning_content
  }
  return ''
}

/**
 * Read assistant text from `content` (and content parts).
 * Reasoning is never returned for free-text; JSON callers may opt in when
 * reasoning contains a parseable object (never raw chain-of-thought alone).
 */
export function extractOpenRouterText(
  message: unknown,
  options?: { allowReasoningJson?: boolean },
): string {
  if (!message || typeof message !== 'object') return ''
  const record = message as {
    content?: unknown
    reasoning?: unknown
    reasoning_content?: unknown
  }
  const content = record.content
  let text = ''
  if (typeof content === 'string') text = content
  else if (Array.isArray(content)) text = content.map(partText).join('')
  if (text.trim()) return text
  if (!options?.allowReasoningJson) return ''
  const reasoning = extractReasoningText(record)
  if (reasoning && containsJsonObject(reasoning)) return reasoning
  return ''
}

export async function callOpenRouter(request: OpenRouterRequest): Promise<OpenRouterResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY || config.optional.openrouter.apiKey
  if (!apiKey) throw new Error('OpenRouter API key not configured')

  const model = request.model || config.optional.openrouter.defaultModel
  const startTime = Date.now()
  const userContent: string | ContentPart[] = request.images?.length
    ? [
        { type: 'text', text: request.prompt },
        ...request.images.map((image) => ({
          type: 'image_url' as const,
          image_url: { url: `data:${image.mimeType};base64,${image.data}` },
        })),
      ]
    : request.prompt

  const body: Record<string, unknown> = {
    model,
    messages: [
      ...(request.systemInstruction ? [{ role: 'system', content: request.systemInstruction }] : []),
      { role: 'user', content: userContent },
    ],
    temperature: request.temperature ?? 0.3,
    max_tokens: request.maxTokens ?? 4096,
  }

  if (request.excludeReasoning || /lightning|nemotron|:free/i.test(model)) {
    body.reasoning = { exclude: true }
  }

  if (request.jsonSchema && model.includes('super-vl')) {
    body.response_format = {
      type: 'json_schema',
      json_schema: {
        name: 'catalyst_result',
        strict: false,
        schema: request.jsonSchema,
      },
    }
  }

  const { deadlineSignal } = await import('@/lib/ai/deadline')
  const signal = deadlineSignal({
    deadlineAt: request.deadlineAt,
    timeoutMs: request.timeoutMs ?? 15_000,
    parent: request.signal,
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
      body: JSON.stringify(body),
      signal,
    })
  } catch (error: unknown) {
    const name = error instanceof Error ? error.name : ''
    if (name === 'AbortError' || name === 'TimeoutError') {
      throw Object.assign(new Error(`OpenRouter timeout after ${request.timeoutMs ?? 15_000}ms`), {
        status: 504,
      })
    }
    throw error
  }

  const rawBody = await response.text()
  const rawPreview = rawBody.slice(0, 200)
  if (!response.ok) {
    console.warn('[openrouter] http error', {
      status: response.status,
      model,
      preview: rawPreview,
    })
    throw Object.assign(new Error(`OpenRouter error (${response.status}): ${rawPreview}`), {
      status: response.status,
    })
  }

  let data: {
    choices?: Array<{ finish_reason?: string; message?: unknown }>
  } = {}
  try {
    data = JSON.parse(rawBody) as typeof data
  } catch {
    console.warn('[openrouter] non-json body', { status: response.status, model, preview: rawPreview })
    throw new Error(`OpenRouter error (${response.status}): ${rawPreview}`)
  }

  const choice = data.choices?.[0]
  const finishReason = choice?.finish_reason || null
  const text = extractOpenRouterText(choice?.message, {
    allowReasoningJson: request.allowReasoningJson,
  })
  console.info('[openrouter] reply', {
    status: response.status,
    model,
    finish_reason: finishReason,
    chars: text.trim().length,
    preview: rawPreview,
  })

  await logApiCall({
    service: 'openrouter',
    endpoint: model,
    method: 'POST',
    statusCode: 200,
    responseTime: Date.now() - startTime,
    fallbackUsed: false,
  })

  return {
    text,
    model: `openrouter/${model}`,
    status: response.status,
    finishReason,
    rawPreview,
  }
}

/** Strip fences / think tags, then keep JSON object slices for structured outputs. */
export function cleanAIResponse(text: string): string {
  let cleaned = cleanProseResponse(text)
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1)
  }
  return cleaned
}

/** Prose-safe cleaner for interview replies — never slice to a JSON object. */
export function cleanProseResponse(text: string): string {
  let cleaned = String(text || '').trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json|markdown|text)?\n?/, '').replace(/\n?```$/, '')
  }
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  cleaned = cleaned.replace(/^\s*Interviewer:\s*/i, '').trim()
  return cleaned
}
