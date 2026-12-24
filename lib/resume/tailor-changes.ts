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

/** Every rewritten line is a rejectable change, not only the model's short rewrite list. */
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
  const extra: TailorChange[] = []

  const limit = Math.max(originalLines.length, tailoredLines.length)
  for (let i = 0; i < limit; i += 1) {
    const before = originalLines[i] || ''
    const after = tailoredLines[i] || ''
    if (!before || !after || before === after) continue
    const key = `${before}=>${after}`
    if (seen.has(key)) continue
    seen.add(key)
    extra.push({
      id: `diff-${i}-${before.slice(0, 12)}`,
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
