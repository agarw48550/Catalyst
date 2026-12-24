import { z } from 'zod'

export const resumeCheckerResultSchema = z.object({
  offTopic: z.boolean(),
  tailoredResume: z.string().max(6000),
  disclaimerAcknowledged: z.boolean().optional(),
  atsScore: z.number(),
  scoreBreakdown: z.object({
    keywords: z.number(),
    impact: z.number(),
    structure: z.number(),
    relevance: z.number(),
  }),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  priorityFixes: z.array(z.object({
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    title: z.string(),
    detail: z.string(),
  })).max(5),
  bulletRewrites: z.array(z.object({
    before: z.string(),
    after: z.string(),
    why: z.string(),
  })).max(20),
  suggestions: z.array(z.string()),
  summary: z.string(),
})

export type ResumeCheckerResult = z.infer<typeof resumeCheckerResultSchema>
