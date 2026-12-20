import { normalizeUrl, type JobMatchItem } from './match-schema'

const TARGET_MATCHES = 6
const CAP_MATCHES = 8

/** When AI returns a thin set, pad with validated heuristic cards instead of dropping volume. */
export function mergeSparseMatches(
  primary: JobMatchItem[],
  backup: JobMatchItem[],
  options: { target?: number; cap?: number } = {}
): JobMatchItem[] {
  const target = options.target ?? TARGET_MATCHES
  const cap = options.cap ?? CAP_MATCHES
  if (primary.length === 0) return backup.slice(0, cap)
  if (primary.length >= target) return primary.slice(0, cap)
  if (backup.length === 0) return primary.slice(0, cap)

  const seen = new Set(primary.map((item) => normalizeUrl(item.url)))
  const out = [...primary]
  for (const item of backup) {
    if (out.length >= cap) break
    const key = normalizeUrl(item.url)
    if (seen.has(key)) continue
    out.push(item)
    seen.add(key)
  }

  // If still sparse and backup alone is clearly richer, prefer the fuller set.
  if (out.length < target && backup.length > out.length) {
    return backup.slice(0, cap)
  }
  return out.slice(0, cap)
}

export type CandidateFateReason =
  | 'kept'
  | 'ai-omitted'
  | 'heuristic-cap'
  | 'not-in-final'
  | 'url-mismatch'

export type CandidateFate = {
  title: string
  company: string
  url: string
  reason: CandidateFateReason
}

/**
 * Explain why each gathered candidate is missing from the final match cards.
 * Used to diagnose "found 13 candidates, returned 3" volume collapses.
 */
export function explainCandidateFates(
  candidates: Array<{ title: string; company?: string; url: string }>,
  finalMatches: Array<{ url: string }>,
  options: { heuristicUrls?: Set<string>; aiUrls?: Set<string> } = {}
): CandidateFate[] {
  const finalUrls = new Set(finalMatches.map((item) => normalizeUrl(item.url)))
  const heuristicUrls = options.heuristicUrls
  const aiUrls = options.aiUrls

  return candidates.map((candidate) => {
    const key = normalizeUrl(candidate.url)
    if (finalUrls.has(key)) {
      return {
        title: candidate.title,
        company: candidate.company || '',
        url: candidate.url,
        reason: 'kept' as const,
      }
    }
    let reason: CandidateFateReason = 'not-in-final'
    if (aiUrls && !aiUrls.has(key) && heuristicUrls?.has(key)) {
      reason = 'ai-omitted'
    } else if (heuristicUrls && !heuristicUrls.has(key)) {
      reason = 'heuristic-cap'
    } else if (aiUrls && !aiUrls.has(key)) {
      reason = 'ai-omitted'
    }
    return {
      title: candidate.title,
      company: candidate.company || '',
      url: candidate.url,
      reason,
    }
  })
}
