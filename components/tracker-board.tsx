'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import {
  JOB_TRACKER_STATUSES,
  OUTREACH_TRACKER_STATUSES,
  type JobTrackerStatus,
  type OutreachTrackerStatus,
} from '@/lib/tracker/status'
import { JobTrackerStatusControl, OutreachTrackerStatusControl } from '@/components/tracker-status-control'
import { isUnknownCompany } from '@/lib/jobs/company-from-title'

type Filter = 'all' | 'jobs' | 'outreach'

interface JobRow {
  id: string
  job_title: string
  company: string
  tracker_status?: string | null
  follow_up_at?: string | null
}

interface DraftRow {
  id: string
  companyKey: string
  company: string
  outreachStatus?: string
  followUpAt?: string | null
  subject?: string
}

const JOB_LABEL: Record<JobTrackerStatus, TranslationKey> = {
  saved: 'tracker.jobs.saved',
  applied: 'tracker.jobs.applied',
  interviewing: 'tracker.jobs.interviewing',
  offer: 'tracker.jobs.offer',
  rejected: 'tracker.jobs.rejected',
}

const OUTREACH_LABEL: Record<OutreachTrackerStatus, TranslationKey> = {
  draft: 'tracker.outreach.draft',
  sent: 'tracker.outreach.sent',
  replied: 'tracker.outreach.replied',
  no_reply: 'tracker.outreach.no_reply',
}

export function TrackerBoard() {
  const { t } = useLanguage()
  const [filter, setFilter] = useState<Filter>('all')
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [drafts, setDrafts] = useState<DraftRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [appsRes, draftsRes] = await Promise.all([
        fetch('/api/applications'),
        fetch('/api/jobs/cold-email-drafts'),
      ])
      if (!appsRes.ok) {
        setLoadError(t('tracker.loadError'))
      } else {
        const payload = await appsRes.json()
        setJobs(Array.isArray(payload.applications) ? payload.applications : [])
      }
      if (draftsRes.ok) {
        const payload = await draftsRes.json()
        setDrafts(Array.isArray(payload.drafts) ? payload.drafts : [])
      }
    } catch {
      setLoadError(t('tracker.loadError'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const jobGroups = useMemo(() => {
    const map = Object.fromEntries(JOB_TRACKER_STATUSES.map((s) => [s, [] as JobRow[]])) as Record<
      JobTrackerStatus,
      JobRow[]
    >
    for (const job of jobs) {
      const status = (JOB_TRACKER_STATUSES.includes(job.tracker_status as JobTrackerStatus)
        ? job.tracker_status
        : 'saved') as JobTrackerStatus
      map[status].push(job)
    }
    return map
  }, [jobs])

  const outreachGroups = useMemo(() => {
    const map = Object.fromEntries(
      OUTREACH_TRACKER_STATUSES.map((s) => [s, [] as DraftRow[]]),
    ) as Record<OutreachTrackerStatus, DraftRow[]>
    for (const draft of drafts) {
      const status = (OUTREACH_TRACKER_STATUSES.includes(draft.outreachStatus as OutreachTrackerStatus)
        ? draft.outreachStatus
        : 'draft') as OutreachTrackerStatus
      map[status].push(draft)
    }
    return map
  }, [drafts])

  async function patchJob(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) return
    const payload = await response.json()
    const updated = payload.application as JobRow
    setJobs((current) => current.map((row) => (row.id === id ? { ...row, ...updated } : row)))
  }

  async function patchDraft(draft: DraftRow, body: Record<string, unknown>) {
    // Status-only updates omit subject/body so the PUT stays partial and cannot wipe draft text.
    const response = await fetch('/api/jobs/cold-email-drafts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company: draft.company,
        companyKey: draft.companyKey,
        ...body,
      }),
    })
    if (!response.ok) return
    await load()
  }

  const empty =
    !loading &&
    ((filter === 'jobs' && jobs.length === 0) ||
      (filter === 'outreach' && drafts.length === 0) ||
      (filter === 'all' && jobs.length === 0 && drafts.length === 0))

  return (
    <div className="hm-tracker-board">
      <div className="hm-page-hero hm-reveal">
        <h1>{t('tracker.boardTitle')}</h1>
        <p className="lead">{t('tracker.boardLead')}</p>
      </div>

      <div className="hm-app-tabs" role="tablist" aria-label={t('tracker.boardTitle')}>
        {(
          [
            ['all', 'tracker.filterAll'],
            ['jobs', 'tracker.filterJobs'],
            ['outreach', 'tracker.filterOutreach'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            className={`hm-app-tabs__tab${filter === id ? ' is-active' : ''}`}
            onClick={() => setFilter(id)}
          >
            {t(label)}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="hm-dash__note" role="status">
          {t('dash.loading')}
        </p>
      ) : null}

      {loadError ? (
        <div className="hm-dash__empty" role="alert">
          <p>{loadError}</p>
          <button type="button" className="hm-btn" onClick={() => void load()}>
            {t('tracker.retry')}
          </button>
        </div>
      ) : null}

      {empty ? (
        <div className="hm-dash__empty">
          <p>
            {filter === 'jobs'
              ? t('tracker.emptyJobs')
              : filter === 'outreach'
                ? t('tracker.emptyOutreach')
                : t('tracker.emptyAll')}
          </p>
          <Link href="/dashboard/find" className="hm-btn">
            {t('dash.findJob')}
          </Link>
        </div>
      ) : null}

      {(filter === 'all' || filter === 'jobs') &&
        JOB_TRACKER_STATUSES.map((status) => (
          <section key={`job-${status}`} className="hm-tracker-column">
            <h2>
              {t(JOB_LABEL[status])} · {jobGroups[status].length}
            </h2>
            {jobGroups[status].length === 0 ? (
              <p className="hm-dash__note">{t('tracker.emptyJobs')}</p>
            ) : (
              <ul className="hm-tracker-column__list">
                {jobGroups[status].map((job) => {
                  const company = isUnknownCompany(job.company)
                    ? t('jobs.employerUnknown')
                    : job.company
                  return (
                    <li key={job.id} className="hm-dash__form-card">
                      <Link href={`/applications/${job.id}`}>
                        <p className="font-semibold">{job.job_title}</p>
                        <p className="hm-dash__note">{company}</p>
                      </Link>
                      <JobTrackerStatusControl
                        value={status}
                        followUpAt={job.follow_up_at}
                        onChange={(next) =>
                          patchJob(job.id, {
                            trackerStatus: next.trackerStatus,
                            suggestFollowUp: next.suggestFollowUp,
                            followUpAt: next.followUpAt,
                          })
                        }
                      />
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}

      {(filter === 'all' || filter === 'outreach') &&
        OUTREACH_TRACKER_STATUSES.map((status) => (
          <section key={`out-${status}`} className="hm-tracker-column">
            <h2>
              {t(OUTREACH_LABEL[status])} · {outreachGroups[status].length}
            </h2>
            {outreachGroups[status].length === 0 ? (
              <p className="hm-dash__note">{t('tracker.emptyOutreach')}</p>
            ) : (
              <ul className="hm-tracker-column__list">
                {outreachGroups[status].map((draft) => (
                  <li key={draft.id} className="hm-dash__form-card">
                    <Link
                      href={`/dashboard/outreach/compose?company=${encodeURIComponent(draft.company)}`}
                    >
                      <p className="font-semibold">{draft.company}</p>
                      <p className="hm-dash__note">{draft.subject || t('tracker.outreach.draft')}</p>
                    </Link>
                    <OutreachTrackerStatusControl
                      value={status}
                      followUpAt={draft.followUpAt}
                      onChange={(next) =>
                        patchDraft(draft, {
                          outreachStatus: next.outreachStatus,
                          suggestFollowUp: next.suggestFollowUp,
                          followUpAt: next.followUpAt,
                        })
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
    </div>
  )
}
