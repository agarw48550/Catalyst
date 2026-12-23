import { z } from 'zod'
import { EXPERIENCE_LEVELS, POSTED_WITHIN, WORKPLACES } from './filters'

export const jobPollSchema = z.object({
  kind: z.enum(['job', 'internship']),
  field: z.string().trim().min(2).max(120),
  location: z.string().trim().max(80).optional().default(''),
  workplace: z.enum(WORKPLACES).optional().default('any'),
  experience: z.enum(EXPERIENCE_LEVELS).optional(),
  skills: z.string().trim().max(240).optional().default(''),
  startTiming: z.enum(['asap', 'month', 'flexible']).optional(),
  /** How fresh listings should be (days). */
  postedWithin: z.enum(POSTED_WITHIN).optional().default('any'),
  language: z.enum(['en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw']).optional().default('en'),
  /** Listings vs companies to cold-email. Under-18 UI defaults to reach_out. */
  resultMode: z.enum(['listings', 'reach_out']).optional(),
})

export type JobPoll = z.infer<typeof jobPollSchema>

export function pollToSearchQuery(poll: JobPoll): string {
  const bits = [poll.field, poll.kind === 'internship' ? 'internship' : '', poll.skills]
  return bits.filter(Boolean).join(' ').trim()
}
