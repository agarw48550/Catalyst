/**
 * Admin dashboard aggregates. Service-role reads only; never return resume
 * text, job inputs, transcripts, or other user content.
 */

import { clerkClient } from '@clerk/nextjs/server'
import { config } from '@/config'
import { supabaseAdmin } from '@/config/supabase'
import { isResumeAiJobsUnavailableError } from '@/lib/resume/ai-jobs'

const RECENT_SIGNUP_LIMIT = 8
const FAILED_JOB_LIMIT = 20
const RATE_LIMIT_ROW_LIMIT = 25
const ERROR_MESSAGE_MAX = 240
const DAY_MS = 24 * 60 * 60 * 1000

export type AdminRecentSignup = {
  id: string
  name: string | null
  email: string | null
  createdAt: string | null
  lastSignInAt: string | null
}

export type AdminFailedAiJob = {
  id: string
  userId: string
  kind: string
  status: string
  errorCode: string | null
  errorMessage: string | null
  model: string | null
  attempt: number
  createdAt: string
  completedAt: string | null
}

export type AdminRateLimitRow = {
  bucketKeyPrefix: string
  count: number
  windowStart: string
  updatedAt: string
}

export type AdminFeatureHealth = {
  clerk: boolean
  supabaseUrl: boolean
  supabaseAnon: boolean
  supabaseServiceRole: boolean
  supabaseReachable: boolean
  gemini: boolean
  openrouter: boolean
  tavily: boolean
  mailgun: boolean
  resend: boolean
  cronSecret: boolean
  resumeAiJobsTable: boolean
}

export type AdminDashboardStats = {
  generatedAt: string
  users: {
    clerkTotal: number | null
    activityRows: number | null
    activeLast7Days: number | null
    source: 'clerk' | 'activity' | 'unavailable'
  }
  recentSignups: AdminRecentSignup[]
  usage: {
    applications: number | null
    applicationsLast7Days: number | null
    interviewSessions: number | null
    interviewSessionsLast7Days: number | null
    coldEmailDrafts: number | null
    masterResumes: number | null
  }
  ai: {
    jobsTotal: number | null
    jobsLast7Days: number | null
    pending: number | null
    processing: number | null
    complete: number | null
    failed: number | null
    cancelled: number | null
    byKind: Record<string, number>
    byModel: Record<string, number>
    researchFailed: number | null
    researchComplete: number | null
  }
  failedJobs: AdminFailedAiJob[]
  rateLimits: {
    rows: AdminRateLimitRow[]
    highCount: number
    note: string
  }
  health: AdminFeatureHealth
  warnings: string[]
}

function isoDaysAgo(days: number, now = new Date()): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString()
}

function truncate(value: string | null | undefined, max = ERROR_MESSAGE_MAX): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed
}

function toIso(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString()
  }
  if (typeof value === 'string' && value) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toISOString()
  }
  return null
}

async function countRows(
  table: string,
  apply?: (query: any) => any,
): Promise<{ count: number | null; error: string | null; missing?: boolean }> {
  if (!supabaseAdmin) return { count: null, error: 'Supabase admin client is not configured' }
  let query = supabaseAdmin.from(table).select('*', { count: 'exact', head: true })
  if (apply) query = apply(query)
  const { count, error } = await query
  if (error) {
    const missing =
      table === 'resume_ai_jobs'
        ? isResumeAiJobsUnavailableError(error)
        : error.code === '42P01' || /does not exist|Could not find the table/i.test(error.message || '')
    return { count: null, error: error.message, missing }
  }
  return { count: count ?? 0, error: null }
}

function primaryEmail(user: {
  primaryEmailAddressId?: string | null
  emailAddresses?: Array<{ id?: string; emailAddress?: string }>
}): string | null {
  const list = user.emailAddresses || []
  const primary = list.find((entry) => entry.id === user.primaryEmailAddressId) || list[0]
  return primary?.emailAddress || null
}

async function loadClerkUsers(): Promise<{
  total: number | null
  recent: AdminRecentSignup[]
  warning: string | null
}> {
  try {
    const client = await clerkClient()
    const result = await client.users.getUserList({
      limit: RECENT_SIGNUP_LIMIT,
      orderBy: '-created_at',
    })
    const data = Array.isArray(result) ? result : result.data
    const total =
      !Array.isArray(result) && typeof result.totalCount === 'number'
        ? result.totalCount
        : data.length
    const recent = data.map((user) => ({
      id: user.id,
      name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || null,
      email: primaryEmail(user),
      createdAt: toIso(user.createdAt),
      lastSignInAt: toIso(user.lastSignInAt),
    }))
    return { total, recent, warning: null }
  } catch (error) {
    return {
      total: null,
      recent: [],
      warning: `Clerk user list unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
    }
  }
}

async function loadAiBreakdown(): Promise<{
  byKind: Record<string, number>
  byModel: Record<string, number>
  warning: string | null
}> {
  if (!supabaseAdmin) return { byKind: {}, byModel: {}, warning: null }
  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('kind, model')
    .limit(2000)
  if (error) {
    if (isResumeAiJobsUnavailableError(error)) {
      return { byKind: {}, byModel: {}, warning: 'resume_ai_jobs table is not available yet' }
    }
    return { byKind: {}, byModel: {}, warning: `AI job breakdown unavailable: ${error.message}` }
  }
  const byKind: Record<string, number> = {}
  const byModel: Record<string, number> = {}
  for (const row of data || []) {
    const kind = typeof row.kind === 'string' && row.kind ? row.kind : 'unknown'
    const model = typeof row.model === 'string' && row.model ? row.model : 'unknown'
    byKind[kind] = (byKind[kind] || 0) + 1
    byModel[model] = (byModel[model] || 0) + 1
  }
  return { byKind, byModel, warning: null }
}

async function loadFailedJobs(): Promise<{ jobs: AdminFailedAiJob[]; warning: string | null }> {
  if (!supabaseAdmin) return { jobs: [], warning: 'Supabase admin client is not configured' }
  const { data, error } = await supabaseAdmin
    .from('resume_ai_jobs')
    .select('id, user_id, kind, status, error_code, error_message, model, attempt, created_at, completed_at')
    .eq('status', 'failed')
    .order('created_at', { ascending: false })
    .limit(FAILED_JOB_LIMIT)
  if (error) {
    if (isResumeAiJobsUnavailableError(error)) {
      return { jobs: [], warning: 'resume_ai_jobs table is not available yet' }
    }
    return { jobs: [], warning: `Failed AI jobs unavailable: ${error.message}` }
  }
  const jobs = (data || []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    kind: String(row.kind || 'unknown'),
    status: String(row.status || 'failed'),
    errorCode: row.error_code ? String(row.error_code) : null,
    errorMessage: truncate(row.error_message ? String(row.error_message) : null),
    model: row.model ? String(row.model) : null,
    attempt: Number(row.attempt || 0),
    createdAt: String(row.created_at),
    completedAt: row.completed_at ? String(row.completed_at) : null,
  }))
  return { jobs, warning: null }
}

async function loadRateLimits(): Promise<{
  rows: AdminRateLimitRow[]
  highCount: number
  warning: string | null
}> {
  if (!supabaseAdmin) return { rows: [], highCount: 0, warning: 'Supabase admin client is not configured' }
  const since = isoDaysAgo(1)
  const { data, error } = await supabaseAdmin
    .from('api_rate_limits')
    .select('bucket_key, count, window_start, updated_at')
    .gte('updated_at', since)
    .order('count', { ascending: false })
    .limit(RATE_LIMIT_ROW_LIMIT)
  if (error) {
    return { rows: [], highCount: 0, warning: `Rate-limit counters unavailable: ${error.message}` }
  }
  const rows = (data || []).map((row) => ({
    bucketKeyPrefix: String(row.bucket_key || '').slice(0, 12),
    count: Number(row.count || 0),
    windowStart: String(row.window_start),
    updatedAt: String(row.updated_at),
  }))
  return {
    rows,
    highCount: rows.filter((row) => row.count >= 20).length,
    warning: null,
  }
}

async function probeSupabase(): Promise<boolean> {
  if (!supabaseAdmin) return false
  const { error } = await supabaseAdmin.from('user_activity').select('user_id', { count: 'exact', head: true })
  return !error
}

export async function loadAdminDashboardStats(now = new Date()): Promise<AdminDashboardStats> {
  const warnings: string[] = []
  const weekAgo = isoDaysAgo(7, now)

  const [
    clerkUsers,
    activityCount,
    activeCount,
    applications,
    applicationsWeek,
    interviews,
    interviewsWeek,
    drafts,
    resumes,
    jobsTotal,
    jobsWeek,
    pending,
    processing,
    complete,
    failed,
    cancelled,
    researchFailed,
    researchComplete,
    aiBreakdown,
    failedJobs,
    rateLimits,
    supabaseReachable,
    resumeAiJobsProbe,
  ] = await Promise.all([
    loadClerkUsers(),
    countRows('user_activity'),
    countRows('user_activity', (query) => query.gte('last_active_at', weekAgo)),
    countRows('job_applications'),
    countRows('job_applications', (query) => query.gte('created_at', weekAgo)),
    countRows('interview_sessions'),
    countRows('interview_sessions', (query) => query.gte('created_at', weekAgo)),
    countRows('cold_email_drafts'),
    countRows('master_resumes'),
    countRows('resume_ai_jobs'),
    countRows('resume_ai_jobs', (query) => query.gte('created_at', weekAgo)),
    countRows('resume_ai_jobs', (query) => query.eq('status', 'pending')),
    countRows('resume_ai_jobs', (query) => query.eq('status', 'processing')),
    countRows('resume_ai_jobs', (query) => query.eq('status', 'complete')),
    countRows('resume_ai_jobs', (query) => query.eq('status', 'failed')),
    countRows('resume_ai_jobs', (query) => query.eq('status', 'cancelled')),
    countRows('job_applications', (query) => query.eq('research_status', 'failed')),
    countRows('job_applications', (query) => query.eq('research_status', 'complete')),
    loadAiBreakdown(),
    loadFailedJobs(),
    loadRateLimits(),
    probeSupabase(),
    countRows('resume_ai_jobs'),
  ])

  if (clerkUsers.warning) warnings.push(clerkUsers.warning)
  for (const result of [
    activityCount,
    activeCount,
    applications,
    interviews,
    drafts,
    resumes,
    jobsTotal,
  ]) {
    if (result.error && !result.missing) warnings.push(result.error)
  }
  if (jobsTotal.missing) warnings.push('resume_ai_jobs table is not available yet')
  if (aiBreakdown.warning) warnings.push(aiBreakdown.warning)
  if (failedJobs.warning) warnings.push(failedJobs.warning)
  if (rateLimits.warning) warnings.push(rateLimits.warning)

  const usersSource: AdminDashboardStats['users']['source'] =
    clerkUsers.total != null ? 'clerk' : activityCount.count != null ? 'activity' : 'unavailable'

  return {
    generatedAt: now.toISOString(),
    users: {
      clerkTotal: clerkUsers.total,
      activityRows: activityCount.count,
      activeLast7Days: activeCount.count,
      source: usersSource,
    },
    recentSignups: clerkUsers.recent,
    usage: {
      applications: applications.count,
      applicationsLast7Days: applicationsWeek.count,
      interviewSessions: interviews.count,
      interviewSessionsLast7Days: interviewsWeek.count,
      coldEmailDrafts: drafts.count,
      masterResumes: resumes.count,
    },
    ai: {
      jobsTotal: jobsTotal.count,
      jobsLast7Days: jobsWeek.count,
      pending: pending.count,
      processing: processing.count,
      complete: complete.count,
      failed: failed.count,
      cancelled: cancelled.count,
      byKind: aiBreakdown.byKind,
      byModel: aiBreakdown.byModel,
      researchFailed: researchFailed.count,
      researchComplete: researchComplete.count,
    },
    failedJobs: failedJobs.jobs,
    rateLimits: {
      rows: rateLimits.rows,
      highCount: rateLimits.highCount,
      note: 'Counters show current-window usage from the last 24 hours. Historical denial events are not stored separately.',
    },
    health: {
      clerk: Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY),
      supabaseUrl: Boolean(config.supabase.url),
      supabaseAnon: Boolean(config.supabase.anonKey),
      supabaseServiceRole: Boolean(config.supabase.serviceRoleKey),
      supabaseReachable,
      gemini: Boolean(config.gemini.apiKey),
      openrouter: Boolean(config.optional.openrouter.apiKey),
      tavily: Boolean(config.search.tavilyApiKey),
      mailgun: Boolean(config.email.mailgun.apiKey),
      resend: Boolean(config.email.resend.apiKey),
      cronSecret: Boolean(config.security.cronSecret),
      resumeAiJobsTable: resumeAiJobsProbe.count != null,
    },
    warnings: Array.from(new Set(warnings)),
  }
}

/** Strip anything that should never leave the server, even for admins. */
export function sanitizeAdminDashboardStats(stats: AdminDashboardStats): AdminDashboardStats {
  return {
    ...stats,
    failedJobs: stats.failedJobs.map((job) => ({
      id: job.id,
      userId: job.userId,
      kind: job.kind,
      status: job.status,
      errorCode: job.errorCode,
      errorMessage: truncate(job.errorMessage),
      model: job.model,
      attempt: job.attempt,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
    })),
  }
}
