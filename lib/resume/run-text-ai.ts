import { extractJsonObjectPreferring, extractLastJsonObject } from '@/lib/ai/extract-json'
import { isDeadlineError, withDeadline } from '@/lib/ai/deadline'
import { generateWithFallback } from '@/lib/ai/gemini'
import { callOpenRouter, RESUME_VL_MODEL, type OpenRouterImagePart } from '@/lib/ai/openrouter'
import { AI_PROVIDERS_BUSY_MESSAGE } from '@/lib/api/ai-busy'

/**
 * Short per-model budget for each Gemma attempt before OpenRouter.
 */
export const RESUME_TEXT_MODEL_TIMEOUT_MS = 12_000

/**
 * Sync / client-facing wall budget for a single resume AI request (covers every
 * attempt including one format retry). Must stay under the browser timeout.
 * Async background tailor jobs use a longer budget via processTailorJob.
 */
export const RESUME_REQUEST_DEADLINE_MS = 100_000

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

  if (Date.now() >= deadlineAt) {
    throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
  }

  try {
    if (opts.images?.length) {
      const left = Math.max(0, deadlineAt - Date.now())
      if (left < 5_000) {
        throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
      }
      const result = await withDeadline(
        deadlineAt,
        callOpenRouter({
          prompt: opts.prompt,
          model: RESUME_VL_MODEL,
          maxTokens: opts.maxTokens,
          images: opts.images,
          timeoutMs: Math.min(opts.timeoutMs ?? 45_000, left),
          deadlineAt,
          allowReasoningJson: true,
        }),
      )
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
  } catch (error: unknown) {
    if (isDeadlineError(error) || isAiBusyMessage(error)) {
      throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
    }
    throw error
  }
}

function isAiBusyMessage(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /AI_PROVIDERS_BUSY|All AI providers exhausted/i.test(message)
}
