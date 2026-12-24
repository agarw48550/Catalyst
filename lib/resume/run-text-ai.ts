import { extractLastJsonObject } from '@/lib/ai/extract-json'
import { generateWithFallback } from '@/lib/ai/gemini'
import { callOpenRouter, cleanAIResponse, RESUME_VL_MODEL, type OpenRouterImagePart } from '@/lib/ai/openrouter'

/**
 * Prefer fast Gemma text models when no page images; use VL only when needed.
 */
export async function runResumeTextAi(opts: {
  prompt: string
  maxTokens: number
  images?: OpenRouterImagePart[]
}): Promise<{ text: string; model: string }> {
  if (opts.images?.length) {
    const result = await callOpenRouter({
      prompt: opts.prompt,
      model: RESUME_VL_MODEL,
      maxTokens: opts.maxTokens,
      images: opts.images,
    })
    const parsed = extractLastJsonObject(result.text)
    return { text: JSON.stringify(parsed), model: result.model }
  }

  const result = await generateWithFallback({
    prompt: opts.prompt,
    temperature: 0.25,
    maxTokens: opts.maxTokens,
    timeoutMs: 12_000,
  })
  const parsed = extractLastJsonObject(result.text)
  return { text: JSON.stringify(parsed), model: result.model }
}
