import { notFound } from 'next/navigation'
import { AppShell } from '@/components/app-shell'
import { e2eAuthBypassEnabled } from '@/lib/security/is-production'
import type { AdminDashboardStats } from '@/lib/admin/stats'
import { AdminDashboard } from '@/app/admin/admin-dashboard'
import '@/app/admin/admin.css'

export const dynamic = 'force-dynamic'

const fixture: AdminDashboardStats = {
  generatedAt: '2026-12-27T07:00:00.000Z',
  users: { clerkTotal: 28, activityRows: 28, activeLast7Days: 9, source: 'clerk' },
  recentSignups: [
    {
      id: 'user_demo_1',
      name: 'Demo Student',
      email: 'demo.student@example.com',
      createdAt: '2026-12-26T10:00:00.000Z',
      lastSignInAt: '2026-12-26T18:00:00.000Z',
    },
    {
      id: 'user_demo_2',
      name: 'Demo Graduate',
      email: 'demo.graduate@example.com',
      createdAt: '2026-12-25T09:00:00.000Z',
      lastSignInAt: null,
    },
  ],
  usage: {
    applications: 3,
    applicationsLast7Days: 1,
    interviewSessions: 70,
    interviewSessionsLast7Days: 4,
    coldEmailDrafts: 0,
    masterResumes: 0,
  },
  ai: {
    jobsTotal: 6,
    jobsLast7Days: 2,
    pending: 0,
    processing: 1,
    complete: 4,
    failed: 1,
    cancelled: 0,
    byKind: { resume_tailor: 6 },
    byModel: { 'gemma-4-31b-it': 6 },
    researchFailed: 0,
    researchComplete: 1,
  },
  failedJobs: [
    {
      id: 'job_demo_1',
      userId: 'user_demo_1',
      kind: 'resume_tailor',
      status: 'failed',
      errorCode: 'AI_BUSY',
      errorMessage: 'The model is busy. Try again in a moment.',
      model: 'gemma-4-31b-it',
      attempt: 2,
      createdAt: '2026-12-26T11:00:00.000Z',
      completedAt: '2026-12-26T11:01:00.000Z',
    },
  ],
  rateLimits: {
    rows: [
      {
        bucketKeyPrefix: 'a1b2c3d4e5f6',
        count: 24,
        windowStart: '2026-12-27T07:00:00.000Z',
        updatedAt: '2026-12-27T07:10:00.000Z',
      },
    ],
    highCount: 1,
    note: 'Counters show current-window usage from the last 24 hours. Historical denial events are not stored separately.',
  },
  health: {
    clerk: true,
    supabaseUrl: true,
    supabaseAnon: true,
    supabaseServiceRole: true,
    supabaseReachable: false,
    gemini: false,
    openrouter: false,
    tavily: false,
    mailgun: false,
    resend: false,
    cronSecret: false,
    resumeAiJobsTable: true,
  },
  warnings: ['Local preview uses sample data only.'],
}

/** Layout fixture for the admin dashboard. Hidden unless E2E auth bypass is on. */
export default function AdminDashboardPreviewPage() {
  if (!e2eAuthBypassEnabled()) notFound()

  return (
    <AppShell>
      <section className="hm-dash__hero">
        <div>
          <p className="hm-dash__kicker">Admin</p>
          <h1>Catalyst health</h1>
          <p className="hm-dash__lead">
            Sign-ups, usage, AI jobs, and service status. This page is only available to admins.
          </p>
        </div>
      </section>
      <AdminDashboard initial={fixture} />
    </AppShell>
  )
}
