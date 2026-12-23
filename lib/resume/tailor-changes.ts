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

/** Apply accepted/rejected bullet rewrites onto a tailored draft. */
export function applyTailorChanges(baseText: string, changes: TailorChange[]): string {
  let next = baseText
  for (const change of changes) {
    if (change.status === 'rejected' && change.before && next.includes(change.after)) {
      next = next.replace(change.after, change.before)
    }
    if (change.status === 'accepted' && change.before && next.includes(change.before)) {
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
