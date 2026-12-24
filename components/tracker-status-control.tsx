'use client'

import { useState } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import type { TranslationKey } from '@/lib/i18n/translations'
import {
  DEFAULT_FOLLOW_UP_DAYS,
  JOB_TRACKER_STATUSES,
  OUTREACH_TRACKER_STATUSES,
  defaultFollowUpAt,
  type JobTrackerStatus,
  type OutreachTrackerStatus,
} from '@/lib/tracker/status'

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return ''
  return new Date(parsed).toISOString().slice(0, 10)
}

function fromDateInputValue(value: string): string | null {
  if (!value.trim()) return null
  const parsed = Date.parse(`${value.trim()}T12:00:00.000Z`)
  if (Number.isNaN(parsed)) return null
  return new Date(parsed).toISOString()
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

export function JobTrackerStatusControl({
  value,
  followUpAt,
  disabled,
  onChange,
}: {
  value: JobTrackerStatus
  followUpAt?: string | null
  disabled?: boolean
  onChange: (next: {
    trackerStatus: JobTrackerStatus
    followUpAt?: string | null
    suggestFollowUp?: boolean
  }) => Promise<void> | void
}) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const showFollowUp = value === 'applied' || Boolean(followUpAt)

  async function select(status: JobTrackerStatus) {
    if (busy || disabled || status === value) return
    setBusy(true)
    try {
      await onChange({
        trackerStatus: status,
        suggestFollowUp: status === 'applied',
        followUpAt: status === 'applied' && !followUpAt ? defaultFollowUpAt() : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  async function saveFollowUp(next: string) {
    if (busy || disabled) return
    setBusy(true)
    try {
      await onChange({
        trackerStatus: value,
        followUpAt: fromDateInputValue(next),
        suggestFollowUp: false,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hm-tracker-status" onClick={(event) => event.preventDefault()}>
      <p className="hm-tracker-status__label">{t('tracker.statusLabel')}</p>
      <div className="hm-tracker-status__chips" role="group" aria-label={t('tracker.statusLabel')}>
        {JOB_TRACKER_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            className={`hm-tracker-chip${value === status ? ' is-active' : ''}`}
            disabled={busy || disabled}
            aria-pressed={value === status}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void select(status)
            }}
          >
            {t(JOB_LABEL[status])}
          </button>
        ))}
      </div>
      {showFollowUp ? (
        <label className="hm-tracker-status__follow">
          <span>{value === 'applied' ? t('tracker.followUpSuggest') : t('tracker.followUpEdit')}</span>
          <input
            type="date"
            disabled={busy || disabled}
            value={toDateInputValue(followUpAt) || toDateInputValue(defaultFollowUpAt())}
            min={toDateInputValue(new Date().toISOString())}
            onChange={(event) => void saveFollowUp(event.target.value)}
            aria-label={t('tracker.followUpEdit')}
          />
          <span className="hm-dash__note">(+{DEFAULT_FOLLOW_UP_DAYS}d default)</span>
        </label>
      ) : null}
    </div>
  )
}

export function OutreachTrackerStatusControl({
  value,
  followUpAt,
  disabled,
  onChange,
}: {
  value: OutreachTrackerStatus
  followUpAt?: string | null
  disabled?: boolean
  onChange: (next: {
    outreachStatus: OutreachTrackerStatus
    followUpAt?: string | null
    suggestFollowUp?: boolean
  }) => Promise<void> | void
}) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const showFollowUp = value === 'sent' || Boolean(followUpAt)

  async function select(status: OutreachTrackerStatus) {
    if (busy || disabled || status === value) return
    setBusy(true)
    try {
      await onChange({
        outreachStatus: status,
        suggestFollowUp: status === 'sent',
        followUpAt: status === 'sent' && !followUpAt ? defaultFollowUpAt() : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  async function saveFollowUp(next: string) {
    if (busy || disabled) return
    setBusy(true)
    try {
      await onChange({
        outreachStatus: value,
        followUpAt: fromDateInputValue(next),
        suggestFollowUp: false,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hm-tracker-status">
      <p className="hm-tracker-status__label">{t('tracker.statusLabel')}</p>
      <div className="hm-tracker-status__chips" role="group" aria-label={t('tracker.statusLabel')}>
        {OUTREACH_TRACKER_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            className={`hm-tracker-chip${value === status ? ' is-active' : ''}`}
            disabled={busy || disabled}
            aria-pressed={value === status}
            onClick={() => void select(status)}
          >
            {t(OUTREACH_LABEL[status])}
          </button>
        ))}
      </div>
      {showFollowUp ? (
        <label className="hm-tracker-status__follow">
          <span>{value === 'sent' ? t('tracker.followUpSuggest') : t('tracker.followUpEdit')}</span>
          <input
            type="date"
            disabled={busy || disabled}
            value={toDateInputValue(followUpAt) || toDateInputValue(defaultFollowUpAt())}
            min={toDateInputValue(new Date().toISOString())}
            onChange={(event) => void saveFollowUp(event.target.value)}
            aria-label={t('tracker.followUpEdit')}
          />
        </label>
      ) : null}
    </div>
  )
}
