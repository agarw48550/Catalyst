export type TailorChange = {
  id: string
  before: string
  after: string
  why: string
  status: 'pending' | 'accepted' | 'rejected'
}

export function changesFromBulletRewrites(
  rewrites: { before: string; after: string; why: string }[],
): TailorChange[] {
  return rewrites.map((rewrite, index) => ({
    id: `change-${index}-${rewrite.before.slice(0, 12)}`,
    before: rewrite.before,
    after: rewrite.after,
    why: rewrite.why,
    status: 'pending' as const,
  }))
}

function contentLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

/** Longest common subsequence indexes for line alignment (not index-by-index). */
function lcsLinePairs(a: string[], b: string[]): Array<{ ai: number; bi: number }> {
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const pairs: Array<{ ai: number; bi: number }> = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push({ ai: i, bi: j })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1
    } else {
      j += 1
    }
  }
  return pairs
}

const SECTION_HEADING_RE =
  /^(?:professional\s+summary|summary|objective|experience|work\s+experience|education|skills|technical\s+skills|projects|certifications?|activities|achievements|volunteer|extracurriculars?|leadership|awards?)\s*:?\s*$/i

/** Minimum token Jaccard similarity to treat two unmatched lines as a wording change. */
export const MIN_DIFF_SIMILARITY = 0.34

function normalizeTokens(line: string): string[] {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1)
}

export function lineSimilarity(a: string, b: string): number {
  const left = new Set(normalizeTokens(a))
  const right = new Set(normalizeTokens(b))
  if (left.size === 0 || right.size === 0) return 0
  let intersection = 0
  for (const token of left) {
    if (right.has(token)) intersection += 1
  }
  const union = left.size + right.size - intersection
  return union === 0 ? 0 : intersection / union
}

export function isLikelyHeading(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (SECTION_HEADING_RE.test(trimmed)) return true
  if (trimmed.length <= 42 && /^[A-Z][A-Z\s&/.'-]{2,}$/.test(trimmed)) return true
  return false
}

export function isLikelyBullet(line: string): boolean {
  const trimmed = line.trim()
  if (/^[-*•·▪▸►]\s+/.test(trimmed)) return true
  // Long content rows that are not headings behave like bullets for pairing rules
  return trimmed.length > 48 && !isLikelyHeading(trimmed)
}

function compatiblePair(before: string, after: string): boolean {
  if (isLikelyHeading(before) && isLikelyBullet(after)) return false
  if (isLikelyBullet(before) && isLikelyHeading(after)) return false
  if (isLikelyHeading(before) !== isLikelyHeading(after)) return false
  return true
}

/**
 * Pair unmatched lines by similarity. Never pair a heading with a bullet.
 * Drop low-similarity pairs — fewer cards beat wrong cards.
 */
export function pairUnmatchedBySimilarity(
  unmatchedBefore: string[],
  unmatchedAfter: string[],
  minSimilarity = MIN_DIFF_SIMILARITY,
): Array<{ before: string; after: string; score: number }> {
  const usedAfter = new Set<number>()
  const pairs: Array<{ before: string; after: string; score: number; bi: number; ai: number }> = []

  for (let bi = 0; bi < unmatchedBefore.length; bi += 1) {
    const before = unmatchedBefore[bi]
    let bestScore = 0
    let bestAi = -1
    for (let ai = 0; ai < unmatchedAfter.length; ai += 1) {
      if (usedAfter.has(ai)) continue
      const after = unmatchedAfter[ai]
      if (!compatiblePair(before, after)) continue
      const score = lineSimilarity(before, after)
      if (score > bestScore) {
        bestScore = score
        bestAi = ai
      }
    }
    if (bestAi >= 0 && bestScore >= minSimilarity) {
      usedAfter.add(bestAi)
      pairs.push({
        before,
        after: unmatchedAfter[bestAi],
        score: bestScore,
        bi,
        ai: bestAi,
      })
    }
  }

  return pairs
    .sort((a, b) => b.score - a.score)
    .map(({ before, after, score }) => ({ before, after, score }))
}

/**
 * Pair changed lines via LCS so inserts/deletes do not shift unrelated bullets.
 * Remaining unmatched diffs are similarity-paired (never heading↔bullet).
 * Model bulletRewrites stay first.
 */
export function changesFromResumeDiff(
  original: string,
  tailored: string,
  rewrites: { before: string; after: string; why: string }[] = [],
): TailorChange[] {
  const fromModel = changesFromBulletRewrites(rewrites).filter(
    (change) => change.before && change.after && change.before !== change.after,
  )
  const seen = new Set(fromModel.map((change) => `${change.before}=>${change.after}`))
  const originalLines = contentLines(original)
  const tailoredLines = contentLines(tailored)
  const matched = lcsLinePairs(originalLines, tailoredLines)
  const matchedOriginal = new Set(matched.map((pair) => pair.ai))
  const matchedTailored = new Set(matched.map((pair) => pair.bi))

  const unmatchedBefore = originalLines
    .map((line, index) => ({ line, index }))
    .filter((row) => !matchedOriginal.has(row.index))
  const unmatchedAfter = tailoredLines
    .map((line, index) => ({ line, index }))
    .filter((row) => !matchedTailored.has(row.index))

  const similarityPairs = pairUnmatchedBySimilarity(
    unmatchedBefore.map((row) => row.line),
    unmatchedAfter.map((row) => row.line),
  )

  const extra: TailorChange[] = []
  for (const pair of similarityPairs) {
    if (!pair.before || !pair.after || pair.before === pair.after) continue
    const key = `${pair.before}=>${pair.after}`
    if (seen.has(key)) continue
    seen.add(key)
    const originalIndex = unmatchedBefore.find((row) => row.line === pair.before)?.index ?? 0
    extra.push({
      id: `diff-${originalIndex}-${pair.before.slice(0, 12)}`,
      before: pair.before,
      after: pair.after,
      why: 'Wording change from the tailored draft',
      status: 'pending',
    })
  }

  return [...fromModel, ...extra]
}

/**
 * Draft starts as the original resume.
 * Accept applies that rewrite; reject leaves the original line in place.
 */
export function applyTailorChanges(baseText: string, changes: TailorChange[]): string {
  let next = baseText
  for (const change of changes) {
    if (change.status !== 'accepted' || !change.before || !change.after) continue
    if (next.includes(change.before)) {
      next = next.replace(change.before, change.after)
    }
  }
  return next
}

export type ExplainedScore = {
  atsScore: number
  breakdown: { keywords: number; impact: number; structure: number; relevance: number }
  matchedSkills: string[]
  missingSkills: string[]
}

export function formatScoreParts(score: ExplainedScore) {
  return {
    total: score.atsScore,
    parts: [
      { key: 'keywords', value: score.breakdown.keywords },
      { key: 'impact', value: score.breakdown.impact },
      { key: 'structure', value: score.breakdown.structure },
      { key: 'relevance', value: score.breakdown.relevance },
    ],
    matched: score.matchedSkills,
    missed: score.missingSkills,
  }
}
