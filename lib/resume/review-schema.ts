import { z } from 'zod'

export const resumeReviewResultSchema = z.object({
  offTopic: z.boolean(),
  summary: z.string(),
  lookNotes: z.array(z.string()).max(6),
  lengthNotes: z.array(z.string()).max(4),
  wordingNotes: z.array(z.string()).max(6),
  missingFromJob: z.array(z.string()).max(8),
  priorityFixes: z.array(z.object({
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    title: z.string(),
    detail: z.string(),
  })).max(5),
  suggestions: z.array(z.string()).max(8),
})

export type ResumeReviewResult = z.infer<typeof resumeReviewResultSchema>
