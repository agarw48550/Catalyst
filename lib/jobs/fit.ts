import type { JobListing } from './filters'

const STOP = new Set([
  'a', 'an', 'and', 'the', 'or', 'of', 'to', 'in', 'for', 'on', 'with', 'at', 'by',
  'from', 'as', 'is', 'are', 'be', 'this', 'that', 'your', 'you', 'we', 'our',
  'role', 'job', 'team', 'work', 'working', 'experience', 'years', 'year',
])

const TITLE_WEIGHT = 4
const HEADER_WEIGHT = 2
const BODY_WEIGHT = 1

export function tokenizeFitCorpus(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !STOP.has(token))
}

function uniqueTokens(values: string[]): Set<string> {
  return new Set(values)
}

function weightForToken(
  token: string,
  title: Set<string>,
  header: Set<string>,
  body: Set<string>
): number {
  if (title.has(token)) return TITLE_WEIGHT
  if (header.has(token)) return HEADER_WEIGHT
  if (body.has(token)) return BODY_WEIGHT
  return 0
}

export function computeKeywordFit(input: {
  job: Pick<JobListing, 'title' | 'company' | 'description' | 'location' | 'workplace'>
  resumeText?: string | null
  query?: string | null
}): { score: number; matched: string[]; sampleSize: number } {
  const sourceTokens = uniqueTokens(
    tokenizeFitCorpus(`${input.resumeText || ''} ${input.query || ''}`)
  )
  const title = uniqueTokens(tokenizeFitCorpus(input.job.title))
  const header = uniqueTokens(
    tokenizeFitCorpus(`${input.job.company} ${input.job.location} ${input.job.workplace}`)
  )
  const body = uniqueTokens(tokenizeFitCorpus(input.job.description))

  const sampleSize = title.size + header.size + body.size
  if (!sourceTokens.size || sampleSize === 0) {
    return { score: 0, matched: [], sampleSize }
  }

  let earned = 0
  const matched: string[] = []

  for (const token of sourceTokens) {
    const weight = weightForToken(token, title, header, body)
    if (weight > 0) {
      earned += weight
      matched.push(token)
    }
  }

  const possible = sourceTokens.size * TITLE_WEIGHT
  if (possible === 0) {
    return { score: 0, matched: [], sampleSize }
  }

  const ratio = earned / possible
  const score = Math.max(0, Math.min(99, Math.round(ratio * 100)))
  return { score, matched: matched.slice(0, 8), sampleSize }
}

export function fitBand(score: number): 'low' | 'mid' | 'high' {
  if (score >= 62) return 'high'
  if (score >= 32) return 'mid'
  return 'low'
}