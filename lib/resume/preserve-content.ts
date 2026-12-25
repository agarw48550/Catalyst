/**
 * Ensure tailor output keeps every original section heading and bullet.
 * If the model drops content, merge the missing lines back in.
 */

const SECTION_HEADING_RE =
  /^(?:professional\s+summary|summary|objective|experience|work\s+experience|education|skills|technical\s+skills|projects|certifications?|activities|achievements|volunteer|extracurriculars?|leadership|awards?|publications?)\s*:?\s*$/i

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function isSectionHeading(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (SECTION_HEADING_RE.test(trimmed)) return true
  if (trimmed.length <= 40 && /^[A-Z][A-Z\s&/.'-]{2,}$/.test(trimmed)) return true
  return false
}

function isBullet(line: string): boolean {
  return /^[-*•·▪▸►]\s+/.test(line.trim())
}

function distinctiveTokens(line: string): string[] {
  return normalize(line)
    .split(' ')
    .filter(
      (word) =>
        word.length > 2 &&
        !/^(the|and|for|with|from|that|this|their|about|built|using|using|into|onto|over|under|than|then|also|have|been|were|was|are|is)$/.test(
          word,
        ),
    )
}

/**
 * Lines that must survive tailor: section headings and bullets / substantial content rows.
 */
export function extractPreserveLines(source: string): string[] {
  const lines = source
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const keep: string[] = []
  for (const line of lines) {
    if (isSectionHeading(line)) {
      keep.push(line)
      continue
    }
    if (isBullet(line)) {
      keep.push(line)
      continue
    }
    // Substantial project / experience rows without a bullet marker
    const tokens = distinctiveTokens(line)
    if (tokens.length >= 4 && line.length >= 24 && !/[@]/.test(line) && !/^\+?\d[\d\s()-]{7,}$/.test(line)) {
      keep.push(line)
    }
  }
  return keep
}

function lineCoveredIn(target: string, sourceLine: string): boolean {
  const targetNorm = normalize(target)
  const sourceNorm = normalize(sourceLine)
  if (!sourceNorm) return true
  if (targetNorm.includes(sourceNorm)) return true

  // Short headings: require the heading token itself
  if (isSectionHeading(sourceLine)) {
    const head = sourceNorm.split(' ')[0]
    return Boolean(head) && targetNorm.includes(head)
  }

  const tokens = distinctiveTokens(sourceLine)
  if (tokens.length === 0) return true
  const hits = tokens.filter((token) => targetNorm.includes(token)).length
  // Bullets need most of their distinctive words; short lines need almost all
  const threshold = tokens.length <= 3 ? 1 : Math.ceil(tokens.length * 0.55)
  return hits >= threshold
}

export function findMissingPreserveLines(source: string, tailored: string): string[] {
  return extractPreserveLines(source).filter((line) => !lineCoveredIn(tailored, line))
}

/**
 * Append any dropped section headings / bullets so accepting the draft never loses content.
 */
export function mergeMissingResumeContent(source: string, tailored: string): string {
  const missing = findMissingPreserveLines(source, tailored)
  if (missing.length === 0) return tailored.trim()
  return `${tailored.trimEnd()}\n\n${missing.join('\n')}`.trim()
}

export function resumeContentComplete(source: string, tailored: string): boolean {
  return findMissingPreserveLines(source, tailored).length === 0
}
