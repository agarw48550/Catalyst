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

/**
 * Pair changed lines via LCS so inserts/deletes do not shift unrelated bullets.
 * Model bulletRewrites stay first; remaining unmatched diffs are appended.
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

  const extra: TailorChange[] = []
  const pairCount = Math.min(unmatchedBefore.length, unmatchedAfter.length)
  for (let i = 0; i < pairCount; i += 1) {
    const before = unmatchedBefore[i].line
    const after = unmatchedAfter[i].line
    if (!before || !after || before === after) continue
    const key = `${before}=>${after}`
    if (seen.has(key)) continue
    seen.add(key)
    extra.push({
      id: `diff-${unmatchedBefore[i].index}-${before.slice(0, 12)}`,
      before,
      after,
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
