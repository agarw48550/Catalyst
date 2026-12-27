import { supabaseAdmin } from '@/config/supabase'
import type { ResumeCheckerResult } from '@/lib/resume/checker-schema'
import { runTailorPipeline, type TailorPipelineInput } from '@/lib/resume/run-tailor'

export type ResumeAiJobKind = 'resume_tailor' | 'resume_review' | 'resume_pdf_parse'
export type ResumeAiJobStatus = 'pending' | 'processing' | 'complete' | 'failed' | 'cancelled'

export type ResumeAiJobRow = {
  id: string
  user_id: string
  application_id: string | null
  kind: ResumeAiJobKind
  status: ResumeAiJobStatus
  input: Record<string, unknown>
  result: ResumeCheckerResult | Record<string, unknown> | null
  error_code: string | null
  error_message: string | null
  model: string | null
  attempt: number
  created_at: string
  updated_at: string
  started_at: string | null
  completed_at: string | null
}

export type TailorJobInput = {
  resumeText: string
  jobTitle: string
  company: string
  jobDescription: string
  resumeLanguage: string
  age: number | null
  pageImages?: TailorPipelineInput['pageImages']
}

export function isResumeAiJobsUnavailableError(
  error: { message?: string; code?: string } | null,
): boolean {
  if (!error) return false
  const msg = error.message || ''
  return (
    error.code === '42P01' ||
    /relation .*resume_ai_jobs.* does not exist/i.test(msg) ||
    /Could not find the table/i.test(msg)
  )
}

export async function createTailorJob(opts: {
  userId: string
  applicationId?: string | null
  input: TailorJobInput
}): Promise<{ job: ResumeAiJobRow } | { unavailable: true } | { error: string }> {
  if (!supabaseAdmin) return { unavailable: true }

  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .insert({
      user_id: opts.userId,
      application_id: opts.applicationId || null,
      kind: 'resume_tailor',
      status: 'pending',
      input: opts.input,
    })
    .select('*')
    .single()

  if (error) {
    if (isResumeAiJobsUnavailableError(error)) return { unavailable: true }
    return { error: error.message }
  }
  return { job: data as unknown as ResumeAiJobRow }
}

export async function getResumeAiJobForUser(
  jobId: string,
  userId: string,
): Promise<ResumeAiJobRow | null> {
  if (!supabaseAdmin) return null
  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('*')
    .eq('id', jobId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) return null
  return data as unknown as ResumeAiJobRow
}

export async function getLatestCompleteTailorJobForApplication(
  applicationId: string,
  userId: string,
): Promise<ResumeAiJobRow | null> {
  if (!supabaseAdmin) return null
  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('application_id', applicationId)
    .eq('kind', 'resume_tailor')
    .eq('status', 'complete')
    .order('completed_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  return data as unknown as ResumeAiJobRow
}

async function markJob(jobId: string, patch: Record<string, unknown>): Promise<void> {
  if (!supabaseAdmin) return
  await supabaseAdmin.from('resume_ai_jobs').update(patch).eq('id', jobId)
}

/**
 * Process a pending tailor job. Safe to call from `after()` — uses service role.
 * Background jobs get a longer wall budget than the sync client path.
 */
export async function processTailorJob(jobId: string, deadlineMs = 180_000): Promise<void> {
  if (!supabaseAdmin) return

  const { data: row, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('*')
    .eq('id', jobId)
    .maybeSingle()

  if (error || !row) return
  const job = row as unknown as ResumeAiJobRow
  if (job.status === 'complete' || job.status === 'failed') return

  await markJob(jobId, {
    status: 'processing',
    started_at: new Date().toISOString(),
    attempt: (job.attempt || 0) + 1,
  })

  const input = job.input as unknown as TailorJobInput
  const pipeline = await runTailorPipeline({
    resumeText: input.resumeText,
    jobTitle: input.jobTitle,
    company: input.company,
    jobDescription: input.jobDescription,
    resumeLanguage: input.resumeLanguage,
    age: input.age,
    pageImages: input.pageImages,
    deadlineAt: Date.now() + deadlineMs,
  })

  if (pipeline.ok) {
    await markJob(jobId, {
      status: 'complete',
      result: pipeline.result,
      model: pipeline.model,
      error_code: null,
      error_message: null,
      completed_at: new Date().toISOString(),
    })
    return
  }

  await markJob(jobId, {
    status: 'failed',
    error_code: pipeline.code,
    error_message: pipeline.message,
    completed_at: new Date().toISOString(),
  })
}
