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
    return { text: cleanAIResponse(result.text), model: result.model }
  }

  const result = await generateWithFallback({
    prompt: opts.prompt,
    temperature: 0.25,
    maxTokens: opts.maxTokens,
  })
  return { text: cleanAIResponse(result.text), model: result.model }
}
