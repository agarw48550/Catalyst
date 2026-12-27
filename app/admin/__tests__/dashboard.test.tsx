import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AdminDashboard } from '../admin-dashboard'
import type { AdminDashboardStats } from '@/lib/admin/stats'

vi.mock('@/app/marketing.css', () => ({}))

const stats: AdminDashboardStats = {
  generatedAt: '2026-12-27T07:00:00.000Z',
  users: { clerkTotal: 12, activityRows: 10, activeLast7Days: 4, source: 'clerk' },
  recentSignups: [
    {
      id: 'user_1',
      name: 'Demo Student',
      email: 'demo@example.com',
      createdAt: '2026-12-26T00:00:00.000Z',
      lastSignInAt: '2026-12-26T12:00:00.000Z',
    },
  ],
  usage: {
    applications: 3,
    applicationsLast7Days: 1,
    interviewSessions: 7,
    interviewSessionsLast7Days: 2,
    coldEmailDrafts: 1,
    masterResumes: 1,
  },
  ai: {
    jobsTotal: 5,
    jobsLast7Days: 2,
    pending: 0,
    processing: 1,
    complete: 3,
    failed: 1,
    cancelled: 0,
    byKind: { resume_tailor: 5 },
    byModel: { gemma: 5 },
    researchFailed: 0,
    researchComplete: 2,
  },
  failedJobs: [
    {
      id: 'job_1',
      userId: 'user_1',
      kind: 'resume_tailor',
      status: 'failed',
      errorCode: 'AI_BUSY',
      errorMessage: 'The model is busy.',
      model: 'gemma',
      attempt: 2,
      createdAt: '2026-12-26T08:00:00.000Z',
      completedAt: '2026-12-26T08:01:00.000Z',
    },
  ],
  rateLimits: {
    rows: [
      {
        bucketKeyPrefix: 'abcd1234efgh',
        count: 22,
        windowStart: '2026-12-27T07:00:00.000Z',
        updatedAt: '2026-12-27T07:05:00.000Z',
      },
    ],
    highCount: 1,
    note: 'Counters show current-window usage.',
  },
  health: {
    clerk: true,
    supabaseUrl: true,
    supabaseAnon: true,
    supabaseServiceRole: true,
    supabaseReachable: true,
    gemini: true,
    openrouter: false,
    tavily: true,
    mailgun: false,
    resend: true,
    cronSecret: true,
    resumeAiJobsTable: true,
  },
  warnings: [],
}

describe('AdminDashboard', () => {
  it('renders summary counts, failed jobs, and health without resume content', () => {
    render(<AdminDashboard initial={stats} />)
    expect(screen.getByText('Users')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getByText('Demo Student')).toBeInTheDocument()
    expect(screen.getByText('AI_BUSY')).toBeInTheDocument()
    expect(screen.getByText('The model is busy.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled()
    expect(screen.queryByText(/resumeText/i)).not.toBeInTheDocument()
  })
})
