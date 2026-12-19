import { z } from 'zod'
import { EXPERIENCE_LEVELS, WORKPLACES } from './filters'

export const jobPollSchema = z.object({
  kind: z.enum(['job', 'internship']),
  field: z.string().trim().min(2).max(120),
  location: z.string().trim().max(80).optional().default(''),
  workplace: z.enum(WORKPLACES).optional().default('any'),
  experience: z.enum(EXPERIENCE_LEVELS).optional().default('any'),
  skills: z.string().trim().max(240).optional().default(''),
  startTiming: z.enum(['asap', 'month', 'flexible']).optional().default('flexible'),
  language: z.enum(['en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw']).optional().default('en'),
})

export type JobPoll = z.infer<typeof jobPollSchema>

export function pollToSearchQuery(poll: JobPoll): string {
  const bits = [poll.field, poll.kind === 'internship' ? 'internship' : '', poll.skills]
  return bits.filter(Boolean).join(' ').trim()
}
