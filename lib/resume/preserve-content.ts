/**
 * Ensure tailor output keeps every original section heading and bullet.
 * If the model drops content, re-insert missing lines into their original section.
 * Compare bullets one-by-one so truncated fragments cannot hide behind heading token bleed.
 */

const SECTION_HEADING_RE =
  /^(?:professional\s+summary|summary|objective|experience|work\s+experience|education|skills|technical\s+skills|projects|certifications?|activities|achievements|volunteer|extracurriculars?|leadership|awards?|publications?)\s*:?\s*$/i

/** Best single-line match must keep at least this share of distinctive tokens. */
export const BULLET_TOKEN_COVERAGE_MIN = 0.6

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

function stripBulletMarker(line: string): string {
  return line.trim().replace(/^[-*•·▪▸►]\s+/, '')
}

function bulletMarker(line: string): string {
  const match = line.trim().match(/^([-*•·▪▸►]\s+)/)
  return match?.[1] || '• '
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

/** Share of distinctive tokens from `sourceLine` found in a single `candidate` line. */
export function tokenCoverageRatio(sourceLine: string, candidate: string): number {
  const tokens = distinctiveTokens(sourceLine)
  if (tokens.length === 0) return 1
  const candNorm = normalize(candidate)
  const hits = tokens.filter((token) => candNorm.includes(token)).length
  return hits / tokens.length
}

/**
 * Best single-line coverage in `target` for `sourceLine`.
 * Headings are never treated as a full match for an original bullet.
 */
export function bestLineCoverage(target: string, sourceLine: string): number {
  const sourceNorm = normalize(sourceLine)
  if (!sourceNorm) return 1

  const candidates = target
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  let best = 0
  for (const candidate of candidates) {
    if (isBullet(sourceLine) && isSectionHeading(candidate)) continue
    if (!isBullet(sourceLine) && !isSectionHeading(sourceLine) && isSectionHeading(candidate)) continue
    const exact = normalize(candidate) === sourceNorm || normalize(stripBulletMarker(candidate)) === normalize(stripBulletMarker(sourceLine))
    if (exact) return 1
    best = Math.max(best, tokenCoverageRatio(sourceLine, candidate))
  }
  return best
}

function isFragmentOf(candidate: string, original: string): boolean {
  // Most of the candidate appears in the original, but the candidate keeps little of the original.
  const keepOfOriginal = tokenCoverageRatio(original, candidate)
  const keepOfCandidate = tokenCoverageRatio(candidate, original)
  return keepOfOriginal < BULLET_TOKEN_COVERAGE_MIN && keepOfCandidate >= 0.7
}

function lineCoveredIn(target: string, sourceLine: string): boolean {
  const sourceNorm = normalize(sourceLine)
  if (!sourceNorm) return true

  if (isSectionHeading(sourceLine)) {
    const targetNorm = normalize(target)
    if (targetNorm.includes(sourceNorm)) return true
    const head = sourceNorm.split(' ')[0]
    return Boolean(head) && targetNorm.includes(head)
  }

  // Bullet / content: only single-line matches. Never treat adjacent heading+fragment
  // lines as one substring across the whole resume.
  return bestLineCoverage(target, sourceLine) >= BULLET_TOKEN_COVERAGE_MIN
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

type ParsedSection = { heading: string | null; lines: string[] }

function parseSections(text: string): { preamble: string[]; sections: ParsedSection[] } {
  const rows = text.split('\n')
  const preamble: string[] = []
  const sections: ParsedSection[] = []
  let current: ParsedSection | null = null

  for (const row of rows) {
    const trimmed = row.trim()
    if (trimmed && isSectionHeading(trimmed)) {
      current = { heading: trimmed, lines: [row] }
      sections.push(current)
      continue
    }
    if (current) {
      current.lines.push(row)
    } else {
      preamble.push(row)
    }
  }
  return { preamble, sections }
}

/**
 * Reorder tailored sections to match the source heading order. Extra tailored
 * sections (if any) stay at the end. Keeps original bullet markers when restoring.
 */
export function restoreSectionOrder(source: string, tailored: string): string {
  const sourceHeadings = extractPreserveLines(source).filter(isSectionHeading)
  if (sourceHeadings.length === 0) return tailored.trim()

  const { preamble, sections } = parseSections(tailored)
  if (sections.length === 0) return tailored.trim()

  const used = new Set<number>()
  const ordered: string[] = [...preamble]
  if (ordered.length > 0 && ordered[ordered.length - 1].trim() !== '') {
    ordered.push('')
  }

  for (const heading of sourceHeadings) {
    const needle = normalize(heading)
    const index = sections.findIndex(
      (section, i) => !used.has(i) && section.heading && normalize(section.heading) === needle,
    )
    if (index < 0) continue
    used.add(index)
    if (ordered.length > 0 && ordered[ordered.length - 1].trim() !== '') ordered.push('')
    ordered.push(...sections[index].lines)
  }

  for (let i = 0; i < sections.length; i += 1) {
    if (used.has(i)) continue
    if (ordered.length > 0 && ordered[ordered.length - 1].trim() !== '') ordered.push('')
    ordered.push(...sections[i].lines)
  }

  return ordered.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * If a tailored line clearly matches an original bullet but lost its marker, put the marker back.
 */
export function restoreBulletMarkers(source: string, tailored: string): string {
  const sourceBullets = extractPreserveLines(source).filter(isBullet)
  if (sourceBullets.length === 0) return tailored

  const lines = tailored.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const row = lines[i]
    const trimmed = row.trim()
    if (!trimmed || isBullet(trimmed) || isSectionHeading(trimmed)) continue

    let bestIdx = -1
    let bestRatio = 0
    for (let s = 0; s < sourceBullets.length; s += 1) {
      const ratio = tokenCoverageRatio(sourceBullets[s], trimmed)
      if (ratio > bestRatio) {
        bestRatio = ratio
        bestIdx = s
      }
    }
    if (bestIdx >= 0 && bestRatio >= BULLET_TOKEN_COVERAGE_MIN) {
      const marker = bulletMarker(sourceBullets[bestIdx])
      const indent = row.match(/^\s*/)?.[0] || ''
      lines[i] = `${indent}${marker}${stripBulletMarker(trimmed)}`
    }
  }
  return lines.join('\n')
}

/**
 * Re-insert missing lines under their original section heading when possible.
 * Falls back to appending only lines that still have no home.
 * Drops truncated fragments that were partial matches of a restored bullet.
 */
export function mergeMissingResumeContent(source: string, tailored: string): string {
  const missing = findMissingPreserveLines(source, tailored)
  if (missing.length === 0) {
    return restoreBulletMarkers(source, restoreSectionOrder(source, tailored.trim()))
  }

  let lines = tailored.split('\n')

  // Remove truncated fragments that only keep a tail of a missing original bullet.
  for (const missingLine of missing) {
    if (isSectionHeading(missingLine)) continue
    lines = lines.filter((row) => {
      const trimmed = row.trim()
      if (!trimmed || isSectionHeading(trimmed)) return true
      return !isFragmentOf(trimmed, missingLine)
    })
  }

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

  return restoreBulletMarkers(source, restoreSectionOrder(source, merged))
}

export function resumeContentComplete(source: string, tailored: string): boolean {
  return findMissingPreserveLines(source, tailored).length === 0
}
