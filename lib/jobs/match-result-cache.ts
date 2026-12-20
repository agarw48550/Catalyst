import { normalizeUrl, type JobMatchItem } from './match-schema'
import { mergeSparseMatches, employerPadPriority } from './match-select'
import type { JobPoll } from './poll'

/** Keep a good result set for a few hours so live gather swings do not collapse cards. */
export const MATCH_RESULT_CACHE_TTL_MS = 3 * 60 * 60 * 1000
export const MATCH_RESULT_CACHE_MIN_QUALITY = 6

type CacheEntry = {
  at: number
  matches: JobMatchItem[]
}

const cache = new Map<string, CacheEntry>()

export function clearMatchResultCache(): void {
  cache.clear()
}

export function matchResultCacheKey(poll: Pick<JobPoll, 'kind' | 'field' | 'location' | 'workplace'>): string {
  return [
    poll.kind,
    (poll.field || '').trim().toLowerCase(),
    (poll.location || '').trim().toLowerCase(),
    (poll.workplace || 'any').trim().toLowerCase(),
  ].join('|')
}

export function readMatchResultCache(key: string, now = Date.now()): JobMatchItem[] | null {
  const hit = cache.get(key)
  if (!hit) return null
  if (now - hit.at > MATCH_RESULT_CACHE_TTL_MS) {
    cache.delete(key)
    return null
  }
  return hit.matches.map((match) => ({ ...match }))
}

export function writeMatchResultCache(key: string, matches: JobMatchItem[], now = Date.now()): void {
  // Seed internship caches from 5+ so the next thin run can pad to the ≥6 floor.
  const isInternship = key.startsWith('internship|')
  const minWrite = isInternship ? 5 : MATCH_RESULT_CACHE_MIN_QUALITY
  if (matches.length < minWrite) return
  const ranked = [...matches].sort(
    (a, b) => employerPadPriority(b.company || '', b.url) - employerPadPriority(a.company || '', a.url)
  )
  cache.set(key, { at: now, matches: ranked.map((match) => ({ ...match })) })
}

/**
 * When a live run returns fewer than 6 quality cards, pad / merge from the cached set.
 */
export function stabilizeMatchResults(
  live: JobMatchItem[],
  cached: JobMatchItem[] | null,
  options: { target?: number; cap?: number; minQuality?: number } = {}
): JobMatchItem[] {
  const minQuality = options.minQuality ?? MATCH_RESULT_CACHE_MIN_QUALITY
  const target = options.target ?? 8
  const cap = options.cap ?? 10
  if (!cached || cached.length === 0) {
    return live.slice(0, cap)
  }
  // Always merge cache for Jobs and Internships — pad when live is thin, and
  // swap in reputable employers when live already cleared the quality floor.
  if (live.length < minQuality || countQualityMatches(live) < minQuality) {
    return mergeSparseMatches(live, cached, { target: Math.max(target, minQuality), cap })
  }
  return mergeSparseMatches(live, cached, { target, cap })
}

export function countQualityMatches(matches: JobMatchItem[]): number {
  return matches.filter((match) => {
    const company = (match.company || '').trim()
    if (!company) return false
    if (employerPadPriority(company, match.url) < 0) return false
    return Boolean(normalizeUrl(match.url))
  }).length
}
