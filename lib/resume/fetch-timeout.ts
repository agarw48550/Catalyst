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

/** Above worst-case server chain: Gemma×2 (20s) + OpenRouter (~55s) ≈ 95s review; tailor allows longer generation. */
export const REVIEW_TIMEOUT_MS = 100_000
export const TAILOR_TIMEOUT_MS = 130_000
export const IMPROVE_TIMEOUT_MS = 60_000
