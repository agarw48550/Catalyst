/** In-memory TTL cache so rate-limited job feeds are not hit on every search. */

type CacheEntry = {
  expiresAt: number
  value: unknown
}

const store = new Map<string, CacheEntry>()

export function clearJobSourceCache(): void {
  store.clear()
}

export function readJobSourceCache<T>(key: string, now = Date.now()): T | null {
  const hit = store.get(key)
  if (!hit) return null
  if (now >= hit.expiresAt) {
    store.delete(key)
    return null
  }
  return hit.value as T
}

export function writeJobSourceCache(key: string, value: unknown, ttlMs: number, now = Date.now()): void {
  if (ttlMs <= 0) return
  store.set(key, { value, expiresAt: now + ttlMs })
}

export async function cachedJobSource<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  now = Date.now()
): Promise<T> {
  const cached = readJobSourceCache<T>(key, now)
  if (cached != null) return cached
  const value = await load()
  writeJobSourceCache(key, value, ttlMs, now)
  return value
}
