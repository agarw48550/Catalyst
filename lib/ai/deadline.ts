import { AI_PROVIDERS_BUSY_MESSAGE } from '@/lib/api/ai-busy'

export class DeadlineExceededError extends Error {
  status = 504
  constructor(message = 'Resume AI deadline exceeded') {
    super(message)
    this.name = 'DeadlineExceededError'
  }
}

/**
 * Race `work` against an absolute wall clock. When the deadline fires, reject with
 * DeadlineExceededError so callers can map to AI_BUSY. Does not cancel `work`
 * by itself — pass `signal` from `deadlineSignal` into fetches/SDK calls.
 */
export function withDeadline<T>(deadlineAt: number | undefined, work: Promise<T>): Promise<T> {
  if (deadlineAt == null) return work
  const left = deadlineAt - Date.now()
  if (left <= 0) {
    return Promise.reject(new DeadlineExceededError())
  }
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new DeadlineExceededError())
    }, left)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/**
 * AbortSignal that fires at `deadlineAt` and/or after `timeoutMs`.
 * Uses setTimeout (fake-timer friendly) instead of AbortSignal.timeout.
 */
export function deadlineSignal(opts: {
  deadlineAt?: number
  timeoutMs?: number
  parent?: AbortSignal
}): AbortSignal {
  const controller = new AbortController()
  const timers: ReturnType<typeof setTimeout>[] = []

  const abort = () => {
    for (const timer of timers) clearTimeout(timer)
    if (!controller.signal.aborted) controller.abort()
  }

  if (opts.parent) {
    if (opts.parent.aborted) {
      abort()
    } else {
      opts.parent.addEventListener('abort', abort, { once: true })
    }
  }

  if (opts.timeoutMs != null && opts.timeoutMs > 0) {
    timers.push(setTimeout(abort, opts.timeoutMs))
  }

  if (opts.deadlineAt != null) {
    const left = opts.deadlineAt - Date.now()
    if (left <= 0) {
      abort()
    } else {
      timers.push(setTimeout(abort, left))
    }
  }

  return controller.signal
}

export function isDeadlineError(error: unknown): boolean {
  if (error instanceof DeadlineExceededError) return true
  const message = error instanceof Error ? error.message : String(error)
  return /deadline exceeded|Resume AI deadline/i.test(message)
}

export async function throwBusyIfDeadline(error: unknown): Promise<never> {
  if (isDeadlineError(error)) {
    throw new Error(AI_PROVIDERS_BUSY_MESSAGE)
  }
  throw error
}
