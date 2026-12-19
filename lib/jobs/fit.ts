import type { JobListing } from './filters'

const STOP = new Set([
  'a', 'an', 'and', 'the', 'or', 'of', 'to', 'in', 'for', 'on', 'with', 'at', 'by',
  'from', 'as', 'is', 'are', 'be', 'this', 'that', 'your', 'you', 'we', 'our',
  'role', 'job', 'team', 'work', 'working', 'experience', 'years', 'year',
])

export function tokenizeFitCorpus(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !STOP.has(token))
}

export function computeKeywordFit(input: {
  job: Pick<JobListing, 'title' | 'company' | 'description' | 'location' | 'workplace'>
  resumeText?: string | null
  query?: string | null
}): { score: number; matched: string[]; sampleSize: number } {
  const resumeTokens = new Set(tokenizeFitCorpus(`${input.resumeText || ''} ${input.query || ''}`))
  const jobTokens = tokenizeFitCorpus(
    `${input.job.title} ${input.job.company} ${input.job.location} ${input.job.workplace} ${input.job.description}`
  )
  const uniqueJob = Array.from(new Set(jobTokens))
  if (!resumeTokens.size || !uniqueJob.length) {
    return { score: 0, matched: [], sampleSize: uniqueJob.length }
  }

  const matched = uniqueJob.filter((token) => resumeTokens.has(token))
  const ratio = matched.length / Math.min(uniqueJob.length, 48)
  const score = Math.max(0, Math.min(99, Math.round(ratio * 100)))
  return { score, matched: matched.slice(0, 8), sampleSize: uniqueJob.length }
}

export function fitBand(score: number): 'low' | 'mid' | 'high' {
  if (score >= 62) return 'high'
  if (score >= 32) return 'mid'
  return 'low'
}
