import { config } from '@/config'
import { logApiCall } from '@/lib/logger'

export const RESUME_VL_MODEL = 'nvidia/nemotron-3.5-super-vl:free'
export const JOBS_LIGHTNING_MODEL = 'nvidia/nemotron-3.5-lightning:free'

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
}

export interface OpenRouterResponse {
  text: string
  model: string
}

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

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

  const response = await fetch(`${config.optional.openrouter.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': config.app.url,
      'X-Title': 'Project Catalyst',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const errBody = await response.text()
    throw new Error(`OpenRouter error (${response.status}): ${errBody.slice(0, 300)}`)
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  const text = Array.isArray(content)
    ? content.map((part: { text?: string } | string) => (typeof part === 'string' ? part : part?.text || '')).join('')
    : typeof content === 'string'
      ? content
      : ''

  await logApiCall({
    service: 'openrouter',
    endpoint: model,
    method: 'POST',
    statusCode: 200,
    responseTime: Date.now() - startTime,
    fallbackUsed: false,
  })

  return { text, model: `openrouter/${model}` }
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
