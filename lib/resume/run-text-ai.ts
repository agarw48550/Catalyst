import { extractJsonObjectPreferring, extractLastJsonObject } from '@/lib/ai/extract-json'
import { generateWithFallback } from '@/lib/ai/gemini'
import { callOpenRouter, RESUME_VL_MODEL, type OpenRouterImagePart } from '@/lib/ai/openrouter'

/**
 * Per-model budget for each Gemma attempt before OpenRouter.
 * Two × 20s + ~55s Nemotron stays under the browser review/tailor budgets.
 */
export const RESUME_TEXT_MODEL_TIMEOUT_MS = 20_000

/**
 * Prefer fast Gemma text models when no page images; use VL only when needed.
 * When `prefer` is set (e.g. zod schema check), pick a top-level object that passes.
 */
export async function runResumeTextAi(opts: {
  prompt: string
  maxTokens: number
  images?: OpenRouterImagePart[]
  prefer?: (value: unknown) => boolean
  timeoutMs?: number
}): Promise<{ text: string; model: string }> {
  const pick = (raw: string) => {
    if (opts.prefer) return extractJsonObjectPreferring(raw, opts.prefer)
    return extractLastJsonObject(raw)
  }

  if (opts.images?.length) {
    const result = await callOpenRouter({
      prompt: opts.prompt,
      model: RESUME_VL_MODEL,
      maxTokens: opts.maxTokens,
      images: opts.images,
      timeoutMs: opts.timeoutMs ?? 45_000,
      allowReasoningJson: true,
    })
    const parsed = pick(result.text)
    return { text: JSON.stringify(parsed), model: result.model }
  }

  const result = await generateWithFallback({
    prompt: opts.prompt,
    temperature: 0.25,
    maxTokens: opts.maxTokens,
    timeoutMs: opts.timeoutMs ?? RESUME_TEXT_MODEL_TIMEOUT_MS,
    expectJson: true,
  })
  const parsed = pick(result.text)
  return { text: JSON.stringify(parsed), model: result.model }
}
