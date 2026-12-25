import { extractJsonObjectPreferring, extractLastJsonObject } from '@/lib/ai/extract-json'
import { generateWithFallback } from '@/lib/ai/gemini'
import { callOpenRouter, RESUME_VL_MODEL, type OpenRouterImagePart } from '@/lib/ai/openrouter'

/**
 * Short per-model budget for each Gemma attempt before OpenRouter.
 * Two × 12s + ~55s Nemotron stays under the browser review/tailor budgets.
 */
export const RESUME_TEXT_MODEL_TIMEOUT_MS = 12_000

/**
 * Absolute wall budget for a resume AI call so the server answers before the
 * browser gives up (review 100s / tailor 130s). Leave margin for JSON parse + truth-guard.
 */
export const RESUME_REQUEST_DEADLINE_MS = 110_000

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
  /** Absolute epoch ms; defaults to now + RESUME_REQUEST_DEADLINE_MS. */
  deadlineAt?: number
}): Promise<{ text: string; model: string }> {
  const pick = (raw: string) => {
    if (opts.prefer) return extractJsonObjectPreferring(raw, opts.prefer)
    return extractLastJsonObject(raw)
  }
  const deadlineAt = opts.deadlineAt ?? Date.now() + RESUME_REQUEST_DEADLINE_MS

  if (opts.images?.length) {
    const left = Math.max(5_000, deadlineAt - Date.now())
    const result = await callOpenRouter({
      prompt: opts.prompt,
      model: RESUME_VL_MODEL,
      maxTokens: opts.maxTokens,
      images: opts.images,
      timeoutMs: Math.min(opts.timeoutMs ?? 45_000, left),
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
    deadlineAt,
    expectJson: true,
  })
  const parsed = pick(result.text)
  return { text: JSON.stringify(parsed), model: result.model }
}
