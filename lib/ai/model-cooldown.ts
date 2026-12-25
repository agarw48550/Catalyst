/**
 * In-memory cooldown for models that recently 503'd or timed out.
 * Survives within a warm serverless instance for a few minutes so we skip
 * known-bad Gemma attempts instead of burning ~20s each.
 */

const DEFAULT_COOLDOWN_MS = 3 * 60 * 1000

const coolUntil = new Map<string, number>()

export function markModelCool(model: string, cooldownMs = DEFAULT_COOLDOWN_MS): void {
  const until = Date.now() + Math.max(1_000, cooldownMs)
  const prev = coolUntil.get(model) ?? 0
  if (until > prev) coolUntil.set(model, until)
}

export function isModelCool(model: string, now = Date.now()): boolean {
  const until = coolUntil.get(model)
  if (until == null) return false
  if (until <= now) {
    coolUntil.delete(model)
    return false
  }
  return true
}

export function filterCoolModels<T extends string>(models: readonly T[], now = Date.now()): T[] {
  return models.filter((model) => !isModelCool(model, now))
}

/** Test helper — clears all cooldowns. */
export function resetModelCooldowns(): void {
  coolUntil.clear()
}
