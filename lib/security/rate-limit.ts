import { createHash } from 'node:crypto'
import { supabaseAdmin } from '@/config/supabase'

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  resetAt: number
}

type MemoryBucket = { count: number; resetAt: number }

/** Process-local fallback when Supabase admin is unavailable (local/dev). */
const memoryBuckets = new Map<string, MemoryBucket>()

const MEMORY_MAX_KEYS = 5_000

function pruneMemory(now: number) {
  if (memoryBuckets.size < MEMORY_MAX_KEYS) {
    for (const [key, bucket] of memoryBuckets) {
      if (bucket.resetAt < now) memoryBuckets.delete(key)
    }
    return
  }
  for (const [key, bucket] of memoryBuckets) {
    if (bucket.resetAt < now) memoryBuckets.delete(key)
  }
  while (memoryBuckets.size > MEMORY_MAX_KEYS) {
    const first = memoryBuckets.keys().next().value
    if (!first) break
    memoryBuckets.delete(first)
  }
}

function memoryLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  pruneMemory(now)
  const current = memoryBuckets.get(key)
  if (!current || current.resetAt <= now) {
    const resetAt = now + windowMs
    memoryBuckets.set(key, { count: 1, resetAt })
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt }
  }
  current.count += 1
  return {
    allowed: current.count <= limit,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
  }
}

/**
 * Sliding fixed-window limiter backed by Supabase `api_rate_limits` (service role).
 * Falls back to process memory when admin client is missing (tests / local without DB).
 */
export async function enforceRateLimit(input: {
  key: string
  limit: number
  windowMs: number
}): Promise<RateLimitResult> {
  const { key, limit, windowMs } = input
  if (!supabaseAdmin) return memoryLimit(key, limit, windowMs)

  const now = Date.now()
  const windowStartIso = new Date(now - (now % windowMs)).toISOString()
  const resetAt = now - (now % windowMs) + windowMs

  try {
    const { data: existing, error: readError } = await supabaseAdmin
      .from('api_rate_limits')
      .select('count, window_start')
      .eq('bucket_key', key)
      .maybeSingle()

    if (readError) {
      console.error('[rate-limit] read failed', readError.message)
      return memoryLimit(key, limit, windowMs)
    }

    if (!existing || new Date(existing.window_start).getTime() < now - (now % windowMs)) {
      const { error: upsertError } = await supabaseAdmin.from('api_rate_limits').upsert(
        {
          bucket_key: key,
          window_start: windowStartIso,
          count: 1,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'bucket_key' },
      )
      if (upsertError) {
        console.error('[rate-limit] upsert failed', upsertError.message)
        return memoryLimit(key, limit, windowMs)
      }
      return { allowed: true, remaining: Math.max(0, limit - 1), resetAt }
    }

    const nextCount = Number(existing.count || 0) + 1
    const { error: updateError } = await supabaseAdmin
      .from('api_rate_limits')
      .update({ count: nextCount, updated_at: new Date().toISOString() })
      .eq('bucket_key', key)
      .eq('window_start', existing.window_start)

    if (updateError) {
      console.error('[rate-limit] update failed', updateError.message)
      return memoryLimit(key, limit, windowMs)
    }

    return {
      allowed: nextCount <= limit,
      remaining: Math.max(0, limit - nextCount),
      resetAt,
    }
  } catch (error) {
    console.error('[rate-limit] unexpected', error instanceof Error ? error.message : error)
    return memoryLimit(key, limit, windowMs)
  }
}

export function rateLimitHeaders(result: RateLimitResult, limit: number): HeadersInit {
  return {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  }
}

export function hashRateKey(parts: string[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 48)
}

/** Daily global budget counter (UTC day). */
export async function consumeDailyBudget(input: {
  name: string
  limit: number
}): Promise<RateLimitResult> {
  const day = new Date().toISOString().slice(0, 10)
  return enforceRateLimit({
    key: `budget:${input.name}:${day}`,
    limit: input.limit,
    windowMs: 24 * 60 * 60 * 1000,
  })
}
