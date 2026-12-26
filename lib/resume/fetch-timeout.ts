export class ResumeRequestTimeoutError extends Error {
  constructor(message = 'Request timed out') {
    super(message)
    this.name = 'ResumeRequestTimeoutError'
  }
}

/** Fetch with a hard client timeout; clears the abort timer on settle. */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    })
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ResumeRequestTimeoutError()
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ResumeRequestTimeoutError()
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Client budgets must exceed server wall deadlines so the UI gets AI_BUSY
 * (or a completed async job) instead of a raw abort.
 * Review server deadline ≈ 100s → client 130s.
 * Tailor sync fallback deadline ≈ 140s → client 155s.
 * Tailor async poll covers background OpenRouter (often 90–180s) → 4 minutes.
 */
export const REVIEW_TIMEOUT_MS = 130_000
export const TAILOR_TIMEOUT_MS = 155_000
export const TAILOR_POLL_TIMEOUT_MS = 240_000
export const TAILOR_POLL_INTERVAL_MS = 2_000
export const IMPROVE_TIMEOUT_MS = 60_000
