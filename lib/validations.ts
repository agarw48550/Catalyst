/**
 * Zod validation schemas for all API route inputs.
 * Centralised to ensure consistent validation across the app.
 */
import { z } from 'zod'
import { httpUrlSchema } from '@/lib/security/http-url'

// ── Sanitisation helpers ────────────────────────────────────────────
/** Strip control characters and excessive whitespace */
function sanitize(val: string) {
    return val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim()
}

const safeString = (max: number) =>
    z.string().transform(sanitize).pipe(z.string().min(1).max(max))

// ── Resume Tailor ───────────────────────────────────────────────────
export const RESUME_INPUT_MAX_CHARS = 20_000

export const resumeOutputLanguageSchema = z.enum(['en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw'])
export type ResumeOutputLanguage = z.infer<typeof resumeOutputLanguageSchema>

const resumeImageSchema = z.object({
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(1).max(1_800_000),
})

export const resumeReviewSchema = z.object({
    resumeText: safeString(RESUME_INPUT_MAX_CHARS),
    jobTitle: z.string().max(200).optional().default(''),
    company: z.string().max(200).optional().default(''),
    jobDescription: safeString(RESUME_INPUT_MAX_CHARS).optional(),
    resumeLanguage: resumeOutputLanguageSchema.optional().default('en'),
    applicationId: z.string().uuid().optional(),
    pageCount: z.number().int().min(1).max(20).optional(),
    pageImages: z.array(resumeImageSchema).max(2).optional(),
})
export type ResumeReviewInput = z.infer<typeof resumeReviewSchema>

export const resumeTailorSchema = z.object({
    resumeText: safeString(RESUME_INPUT_MAX_CHARS),
    jobTitle: z.string().max(200).optional().default(''),
    company: z.string().max(200).optional().default(''),
    jobDescription: safeString(RESUME_INPUT_MAX_CHARS).optional(),
    resumeLanguage: resumeOutputLanguageSchema.optional().default('en'),
    applicationId: z.string().uuid().optional(),
    consentToAiRewrite: z.literal(true),
    acknowledgeAiMistakes: z.literal(true),
    pageCount: z.number().int().min(1).max(20).optional(),
    pageImages: z.array(resumeImageSchema).max(2).optional(),
})
export type ResumeTailorInput = z.infer<typeof resumeTailorSchema>

// ── Job Applications ────────────────────────────────────────────────
export const jobApplicationLanguageSchema = resumeOutputLanguageSchema
export type JobApplicationLanguage = ResumeOutputLanguage

export const jobApplicationCreateSchema = z.object({
    jobTitle: safeString(200),
    company: safeString(200),
    jobDescription: safeString(RESUME_INPUT_MAX_CHARS),
    resumeText: z.string().transform(sanitize).pipe(z.string().max(RESUME_INPUT_MAX_CHARS)).optional().default(''),
    language: jobApplicationLanguageSchema.optional().default('en'),
    sourceUrl: httpUrlSchema.optional(),
    listingKind: z.enum(['job', 'internship']).optional(),
})
export type JobApplicationCreateInput = z.infer<typeof jobApplicationCreateSchema>

export const interviewDifficultySchema = z.enum(['easy', 'normal', 'hard'])
export type InterviewDifficulty = z.infer<typeof interviewDifficultySchema>

export const interviewSessionSchema = z.object({
    applicationId: z.string().uuid(),
    difficulty: interviewDifficultySchema.optional().default('normal'),
    language: resumeOutputLanguageSchema.optional(),
    pace: z.enum(['slow', 'normal', 'fast']).optional().default('normal'),
})
export type InterviewSessionInput = z.infer<typeof interviewSessionSchema>

export const jobTrackerStatusSchema = z.enum([
    'saved',
    'applied',
    'interviewing',
    'offer',
    'rejected',
])
export const outreachTrackerStatusSchema = z.enum(['draft', 'sent', 'replied', 'no_reply'])
export const onboardingGoalSchema = z.enum(['internship', 'job', 'reach_out', 'resume'])

export const jobApplicationUpdateSchema = z
    .object({
        resumeText: safeString(RESUME_INPUT_MAX_CHARS).optional(),
        language: jobApplicationLanguageSchema.optional(),
        trackerStatus: jobTrackerStatusSchema.optional(),
        followUpAt: z.string().datetime().nullable().optional(),
        followUpNote: z.string().trim().max(400).nullable().optional(),
        /** When true with Applied, set follow_up_at to +7 days if not already set. */
        suggestFollowUp: z.boolean().optional(),
    })
    .refine(
        (data) =>
            data.resumeText !== undefined ||
            data.language !== undefined ||
            data.trackerStatus !== undefined ||
            data.followUpAt !== undefined ||
            data.followUpNote !== undefined,
        { message: 'At least one field is required' },
    )
export type JobApplicationUpdateInput = z.infer<typeof jobApplicationUpdateSchema>

export const interviewSessionUpdateSchema = z.object({
    sessionId: z.string().uuid(),
    transcript: z.array(z.object({
        role: z.enum(['user', 'model']),
        text: z.string(),
    })).optional(),
    status: z.enum(['in_progress', 'completed', 'cancelled']).optional(),
})
export type InterviewSessionUpdateInput = z.infer<typeof interviewSessionUpdateSchema>

// ── Interview Start ─────────────────────────────────────────────────
export const interviewStartSchema = z.object({
    jobRole: safeString(200),
    targetCompany: z.string().max(200).optional().default(''),
    interviewType: z.enum(['technical', 'behavioral', 'hr', 'case']),
    language: z.string().max(50).optional().default('English'),
})
export type InterviewStartInput = z.infer<typeof interviewStartSchema>

// ── Interview Feedback (single answer) ──────────────────────────────
export const interviewFeedbackSchema = z.object({
    question: safeString(1000),
    answer: safeString(5000),
    jobRole: safeString(200),
    interviewType: z.string().max(50).optional().default(''),
})
export type InterviewFeedbackInput = z.infer<typeof interviewFeedbackSchema>

// ── Research ────────────────────────────────────────────────────────
export const researchSchema = z.object({
    query: safeString(500),
    type: z.enum(['company', 'industry', 'salary', 'career-path', 'general']).optional().default('general'),
})
export type ResearchInput = z.infer<typeof researchSchema>

// ── Jobs Search (GET query params) ──────────────────────────────────
export const jobsSearchSchema = z.object({
    q: safeString(200),
    location: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).max(50).optional().default(1),
})
export type JobsSearchInput = z.infer<typeof jobsSearchSchema>

