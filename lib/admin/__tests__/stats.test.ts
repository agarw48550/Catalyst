import { describe, expect, it } from 'vitest'
import { sanitizeAdminDashboardStats, type AdminDashboardStats } from '../stats'

const base: AdminDashboardStats = {
  generatedAt: '2026-12-27T00:00:00.000Z',
  users: { clerkTotal: 1, activityRows: 1, activeLast7Days: 1, source: 'clerk' },
  recentSignups: [],
  usage: {
    applications: 0,
    applicationsLast7Days: 0,
    interviewSessions: 0,
    interviewSessionsLast7Days: 0,
    coldEmailDrafts: 0,
    masterResumes: 0,
  },
  ai: {
    jobsTotal: 1,
    jobsLast7Days: 1,
    pending: 0,
    processing: 0,
    complete: 0,
    failed: 1,
    cancelled: 0,
    byKind: {},
    byModel: {},
    researchFailed: 0,
    researchComplete: 0,
  },
  failedJobs: [
    {
      id: 'job_1',
      userId: 'user_1',
      kind: 'resume_tailor',
      status: 'failed',
      errorCode: 'AI_BUSY',
      errorMessage: 'x'.repeat(300),
      model: 'gemma',
      attempt: 1,
      createdAt: '2026-12-26T00:00:00.000Z',
      completedAt: null,
    },
  ],
  rateLimits: { rows: [], highCount: 0, note: 'n' },
  health: {
    clerk: false,
    supabaseUrl: false,
    supabaseAnon: false,
    supabaseServiceRole: false,
    supabaseReachable: false,
    gemini: false,
    openrouter: false,
    tavily: false,
    mailgun: false,
    resend: false,
    cronSecret: false,
    resumeAiJobsTable: false,
  },
  warnings: [],
}

describe('sanitizeAdminDashboardStats', () => {
  it('truncates failed-job error messages and keeps only safe fields', () => {
    const sanitized = sanitizeAdminDashboardStats(base)
    expect(sanitized.failedJobs[0]?.errorMessage?.endsWith('…')).toBe(true)
    expect(sanitized.failedJobs[0]).toEqual({
      id: 'job_1',
      userId: 'user_1',
      kind: 'resume_tailor',
      status: 'failed',
      errorCode: 'AI_BUSY',
      errorMessage: `${'x'.repeat(240)}…`,
      model: 'gemma',
      attempt: 1,
      createdAt: '2026-12-26T00:00:00.000Z',
      completedAt: null,
    })
    expect(JSON.stringify(sanitized)).not.toContain('resumeText')
    expect(JSON.stringify(sanitized)).not.toContain('jobDescription')
  })
})
