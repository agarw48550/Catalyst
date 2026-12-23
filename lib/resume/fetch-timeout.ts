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

export const REVIEW_TIMEOUT_MS = 90_000
export const TAILOR_TIMEOUT_MS = 120_000
export const IMPROVE_TIMEOUT_MS = 45_000
