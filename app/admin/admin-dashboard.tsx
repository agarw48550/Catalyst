'use client'

import { useState } from 'react'
import type { AdminDashboardStats } from '@/lib/admin/stats'

function formatWhen(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

function displayCount(value: number | null): string {
  return value == null ? '—' : String(value)
}

function HealthItem({ label, ok }: { label: string; ok: boolean }) {
  return (
    <li>
      <span>{label}</span>
      <span className={ok ? 'hm-admin__ok' : 'hm-admin__bad'}>{ok ? 'Ready' : 'Needs attention'}</span>
    </li>
  )
}

export function AdminDashboard({ initial }: { initial: AdminDashboardStats }) {
  const [stats, setStats] = useState(initial)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function refresh() {
    setRefreshing(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/stats', { cache: 'no-store' })
      if (!response.ok) {
        setError('Could not refresh admin stats.')
        return
      }
      const next = (await response.json()) as AdminDashboardStats
      setStats(next)
    } catch {
      setError('Could not refresh admin stats.')
    } finally {
      setRefreshing(false)
    }
  }

  const userCount = stats.users.clerkTotal ?? stats.users.activityRows

  return (
    <div className="hm-admin">
      <div className="hm-admin__toolbar">
        <p className="hm-admin__muted">Updated {formatWhen(stats.generatedAt)}</p>
        <button
          type="button"
          className="hm-btn hm-btn--primary"
          onClick={() => void refresh()}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error ? (
        <p className="hm-admin__muted" role="alert">
          {error}
        </p>
      ) : null}

      <section className="hm-admin__grid hm-admin__grid--stats" aria-label="Summary counts">
        <article className="hm-admin__card">
          <h2>Users</h2>
          <p className="hm-admin__stat">{displayCount(userCount)}</p>
          <p className="hm-admin__muted">
            {stats.users.source === 'clerk'
              ? 'Clerk accounts'
              : stats.users.source === 'activity'
                ? 'Activity rows (Clerk count unavailable)'
                : 'Count unavailable'}
          </p>
        </article>
        <article className="hm-admin__card">
          <h2>Active this week</h2>
          <p className="hm-admin__stat">{displayCount(stats.users.activeLast7Days)}</p>
          <p className="hm-admin__muted">Seen in the last 7 days</p>
        </article>
        <article className="hm-admin__card">
          <h2>Saved roles</h2>
          <p className="hm-admin__stat">{displayCount(stats.usage.applications)}</p>
          <p className="hm-admin__muted">{displayCount(stats.usage.applicationsLast7Days)} added this week</p>
        </article>
        <article className="hm-admin__card">
          <h2>AI jobs failed</h2>
          <p className="hm-admin__stat">{displayCount(stats.ai.failed)}</p>
          <p className="hm-admin__muted">{displayCount(stats.ai.jobsTotal)} resume AI jobs total</p>
        </article>
      </section>

      <section className="hm-admin__card" aria-labelledby="admin-signups-heading">
        <h2 id="admin-signups-heading">Recent sign-ups</h2>
        {stats.recentSignups.length === 0 ? (
          <p className="hm-admin__muted">No recent sign-ups to show.</p>
        ) : (
          <div className="hm-admin__table-wrap">
            <table>
              <caption className="sr-only">Most recent Clerk sign-ups</caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentSignups.map((user) => (
                  <tr key={user.id}>
                    <td data-label="Name">{user.name || '—'}</td>
                    <td data-label="Email">{user.email || '—'}</td>
                    <td data-label="Joined">{formatWhen(user.createdAt)}</td>
                    <td data-label="Last sign-in">{formatWhen(user.lastSignInAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hm-admin__grid" aria-label="Usage and AI">
        <article className="hm-admin__card">
          <h2>Usage</h2>
          <ul className="hm-admin__health">
            <li><span>Interview sessions</span><span>{displayCount(stats.usage.interviewSessions)}</span></li>
            <li><span>Interviews this week</span><span>{displayCount(stats.usage.interviewSessionsLast7Days)}</span></li>
            <li><span>Cold-email drafts</span><span>{displayCount(stats.usage.coldEmailDrafts)}</span></li>
            <li><span>Master resumes</span><span>{displayCount(stats.usage.masterResumes)}</span></li>
          </ul>
        </article>
        <article className="hm-admin__card">
          <h2>AI calls</h2>
          <ul className="hm-admin__health">
            <li><span>Resume AI jobs this week</span><span>{displayCount(stats.ai.jobsLast7Days)}</span></li>
            <li><span>Pending / processing</span><span>{displayCount(stats.ai.pending)} / {displayCount(stats.ai.processing)}</span></li>
            <li><span>Complete</span><span>{displayCount(stats.ai.complete)}</span></li>
            <li><span>Research complete / failed</span><span>{displayCount(stats.ai.researchComplete)} / {displayCount(stats.ai.researchFailed)}</span></li>
          </ul>
        </article>
      </section>

      <section className="hm-admin__card" aria-labelledby="admin-failed-heading">
        <h2 id="admin-failed-heading">Failed AI jobs</h2>
        {stats.failedJobs.length === 0 ? (
          <p className="hm-admin__muted">No failed resume AI jobs.</p>
        ) : (
          <div className="hm-admin__table-wrap">
            <table>
              <caption className="sr-only">Recent failed resume AI jobs</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Code</th>
                  <th scope="col">Model</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {stats.failedJobs.map((job) => (
                  <tr key={job.id}>
                    <td data-label="When">{formatWhen(job.createdAt)}</td>
                    <td data-label="Kind">{job.kind}</td>
                    <td data-label="Code">{job.errorCode || '—'}</td>
                    <td data-label="Model">{job.model || '—'}</td>
                    <td data-label="Detail">{job.errorMessage || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hm-admin__card" aria-labelledby="admin-rate-heading">
        <h2 id="admin-rate-heading">Rate-limit counters</h2>
        <p className="hm-admin__muted">{stats.rateLimits.note}</p>
        {stats.rateLimits.rows.length === 0 ? (
          <p className="hm-admin__muted">No rate-limit counters updated in the last 24 hours.</p>
        ) : (
          <div className="hm-admin__table-wrap">
            <table>
              <caption className="sr-only">Recent rate-limit counters</caption>
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col">Count</th>
                  <th scope="col">Window start</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {stats.rateLimits.rows.map((row) => (
                  <tr key={`${row.bucketKeyPrefix}-${row.windowStart}-${row.updatedAt}`}>
                    <td data-label="Bucket">{row.bucketKeyPrefix}</td>
                    <td data-label="Count">{row.count}</td>
                    <td data-label="Window start">{formatWhen(row.windowStart)}</td>
                    <td data-label="Updated">{formatWhen(row.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hm-admin__card" aria-labelledby="admin-health-heading">
        <h2 id="admin-health-heading">Feature health</h2>
        <ul className="hm-admin__health">
          <HealthItem label="Clerk keys" ok={stats.health.clerk} />
          <HealthItem label="Supabase URL" ok={stats.health.supabaseUrl} />
          <HealthItem label="Supabase anon key" ok={stats.health.supabaseAnon} />
          <HealthItem label="Supabase service role" ok={stats.health.supabaseServiceRole} />
          <HealthItem label="Supabase reachable" ok={stats.health.supabaseReachable} />
          <HealthItem label="Gemini" ok={stats.health.gemini} />
          <HealthItem label="OpenRouter" ok={stats.health.openrouter} />
          <HealthItem label="Tavily" ok={stats.health.tavily} />
          <HealthItem label="Mailgun" ok={stats.health.mailgun} />
          <HealthItem label="Resend" ok={stats.health.resend} />
          <HealthItem label="Cron secret" ok={stats.health.cronSecret} />
          <HealthItem label="Resume AI jobs table" ok={stats.health.resumeAiJobsTable} />
        </ul>
      </section>

      {stats.warnings.length > 0 ? (
        <section className="hm-admin__card" aria-labelledby="admin-warnings-heading">
          <h2 id="admin-warnings-heading">Notes</h2>
          <ul className="hm-admin__warnings">
            {stats.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
