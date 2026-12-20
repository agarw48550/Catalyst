import { normalizeUrl, type JobMatchItem } from './match-schema'
import { isPreferredAtsHost } from './listing-extract'

const TARGET_MATCHES = 6
const CAP_MATCHES = 8

/** Prefer these when padding sparse AI sets (Grab/HCLTech over Yipitdata/SIX). */
const HIGH_PRIORITY_EMPLOYER =
  /^(?:grab|hcltech|hcl\s*tech|telus(?:\s+digital.*)?|dbs(?:\s+bank)?|ocbc|uob|shopee|sea|govtech|csit|dso(?:\s+national.*)?|bytedance|tiktok|carousell|ninja\s*van|manulife|tencent|stripe|google|microsoft|meta|amazon|apple|garena|razer|lazada)$/i

const LOW_PRIORITY_EMPLOYER = /^(?:yipitdata|yipit|six(?:\s+group)?)$/i

export function employerPadPriority(company: string, url = ''): number {
  const name = (company || '').replace(/\s+/g, ' ').trim()
  if (HIGH_PRIORITY_EMPLOYER.test(name)) return 30
  if (LOW_PRIORITY_EMPLOYER.test(name)) return -20
  if (isPreferredAtsHost(url)) return 10
  if (/greenhouse\.io|lever\.co|mycareersfuture|myworkdayjobs/i.test(url)) return 8
  if (/glassdoor|jobstreet|indeed|linkedin/i.test(url)) return -5
  return 0
}

function sortByEmployerPriority(items: JobMatchItem[]): JobMatchItem[] {
  return [...items].sort((a, b) => {
    const delta = employerPadPriority(b.company || '', b.url) - employerPadPriority(a.company || '', a.url)
    if (delta !== 0) return delta
    return 0
  })
}

/**
 * When AI returns a thin or low-priority set, pad / swap with known-employer heuristic cards.
 * Prefer Grab / HCLTech / TELUS over Yipitdata / SIX.
 */
export function mergeSparseMatches(
  primary: JobMatchItem[],
  backup: JobMatchItem[],
  options: { target?: number; cap?: number } = {}
): JobMatchItem[] {
  const target = options.target ?? TARGET_MATCHES
  const cap = options.cap ?? CAP_MATCHES
  if (primary.length === 0) return sortByEmployerPriority(backup).slice(0, cap)
  if (backup.length === 0) return primary.slice(0, cap)

  const rankedBackup = sortByEmployerPriority(backup)
  const seen = new Set(primary.map((item) => normalizeUrl(item.url)))
  let out = [...primary]

  // Pad when under target, preferring high-priority employers first.
  if (out.length < target) {
    for (const item of rankedBackup) {
      if (out.length >= cap) break
      const key = normalizeUrl(item.url)
      if (seen.has(key)) continue
      out.push(item)
      seen.add(key)
    }
  }

  // Swap Yipitdata/SIX (and other low-priority) for Grab/HCLTech before padding further.
  const missingPreferred = rankedBackup.filter(
    (item) =>
      employerPadPriority(item.company || '', item.url) >= 30 && !seen.has(normalizeUrl(item.url))
  )
  for (const pref of missingPreferred) {
    let worstIdx = -1
    let worstScore = Infinity
    for (let i = 0; i < out.length; i += 1) {
      const score = employerPadPriority(out[i].company || '', out[i].url)
      // Only displace clearly low-priority cards (Yipitdata/SIX), not peers like OCBC.
      if (score < 0 && score < worstScore) {
        worstScore = score
        worstIdx = i
      }
    }
    if (worstIdx >= 0) {
      seen.delete(normalizeUrl(out[worstIdx].url))
      out[worstIdx] = pref
      seen.add(normalizeUrl(pref.url))
      continue
    }
    if (out.length < cap) {
      out.push(pref)
      seen.add(normalizeUrl(pref.url))
    }
  }

  // If still sparse and backup alone is richer, prefer the fuller ranked backup.
  if (out.length < target && rankedBackup.length > out.length) {
    return rankedBackup.slice(0, cap)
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
