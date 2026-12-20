import { z } from 'zod'
import { canonicalizeListingUrl } from './listing-url'

export const jobMatchItemSchema = z.object({
  url: z.string().url(),
  title: z.string().min(1),
  company: z.string().optional().default(''),
  companyDomain: z.string().optional(),
  location: z.string().optional().default(''),
  jobType: z.string().optional().default(''),
  source: z.string().optional().default(''),
  details: z.string().optional().default(''),
  whySuggested: z.string().min(1),
  steps: z.array(z.string().min(1)).min(1).max(6),
  linkUnverified: z.boolean().optional(),
  datePosted: z.string().optional(),
})

export const jobMatchResultSchema = z.object({
  matches: z.array(jobMatchItemSchema).max(8),
})

export type JobMatchItem = z.infer<typeof jobMatchItemSchema>
export type JobMatchResult = z.infer<typeof jobMatchResultSchema>

export function keepKnownMatches(matches: JobMatchItem[], allowedUrls: Set<string>): JobMatchItem[] {
  return matches.filter((match) => allowedUrls.has(normalizeUrl(match.url)))
}

export function normalizeUrl(url: string): string {
  const canonical = canonicalizeListingUrl(url)
  if (canonical) return canonical
  try {
    const parsed = new URL(url)
    parsed.hash = ''
    return parsed.toString().replace(/\/$/, '')
  } catch {
    return url.trim()
  }
}
