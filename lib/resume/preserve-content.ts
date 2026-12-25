/**
 * Ensure tailor output keeps every original section heading and bullet.
 * If the model drops content, re-insert missing lines into their original section.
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

  if (isSectionHeading(sourceLine)) {
    const head = sourceNorm.split(' ')[0]
    return Boolean(head) && targetNorm.includes(head)
  }

  const tokens = distinctiveTokens(sourceLine)
  if (tokens.length === 0) return true
  const hits = tokens.filter((token) => targetNorm.includes(token)).length
  const threshold = tokens.length <= 3 ? 1 : Math.ceil(tokens.length * 0.55)
  return hits >= threshold
}

export function findMissingPreserveLines(source: string, tailored: string): string[] {
  return extractPreserveLines(source).filter((line) => !lineCoveredIn(tailored, line))
}

/** Map each content line in the source to the nearest preceding section heading (or ''). */
export function sectionForSourceLine(source: string, line: string): string {
  const lines = source.split('\n').map((row) => row.trim()).filter(Boolean)
  let section = ''
  for (const row of lines) {
    if (isSectionHeading(row)) {
      section = row
      continue
    }
    if (row === line || normalize(row) === normalize(line)) return section
  }
  return section
}

function findHeadingIndex(lines: string[], heading: string): number {
  const needle = normalize(heading)
  return lines.findIndex((line) => isSectionHeading(line) && normalize(line) === needle)
}

/**
 * Re-insert missing lines under their original section heading when possible.
 * Falls back to appending only lines that still have no home.
 */
export function mergeMissingResumeContent(source: string, tailored: string): string {
  const missing = findMissingPreserveLines(source, tailored)
  if (missing.length === 0) return tailored.trim()

  const lines = tailored.split('\n')
  const orphan: string[] = []

  for (const line of missing) {
    if (isSectionHeading(line)) {
      if (!lines.some((row) => isSectionHeading(row) && normalize(row) === normalize(line))) {
        orphan.push(line)
      }
      continue
    }

    const section = sectionForSourceLine(source, line)
    if (!section) {
      orphan.push(line)
      continue
    }

    const headingIndex = findHeadingIndex(lines, section)
    if (headingIndex < 0) {
      // Section itself may be missing — restore heading + line together
      orphan.push(section, line)
      continue
    }

    // Insert after the last non-empty line that still belongs to this section
    let insertAt = headingIndex + 1
    while (insertAt < lines.length) {
      const row = lines[insertAt].trim()
      if (!row) {
        insertAt += 1
        continue
      }
      if (isSectionHeading(row)) break
      insertAt += 1
    }
    lines.splice(insertAt, 0, line)
  }

  let merged = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (orphan.length > 0) {
    // Deduplicate orphan headings already present after inserts
    const stillMissing = orphan.filter((line) => !lineCoveredIn(merged, line))
    if (stillMissing.length > 0) {
      merged = `${merged}\n\n${stillMissing.join('\n')}`.trim()
    }
  }
  return merged
}

export function resumeContentComplete(source: string, tailored: string): boolean {
  return findMissingPreserveLines(source, tailored).length === 0
}
