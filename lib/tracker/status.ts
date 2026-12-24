/** Tracker statuses for saved jobs and cold-email outreach. */

export const JOB_TRACKER_STATUSES = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
] as const

export type JobTrackerStatus = (typeof JOB_TRACKER_STATUSES)[number]

export const OUTREACH_TRACKER_STATUSES = [
  'draft',
  'sent',
  'replied',
  'no_reply',
] as const

export type OutreachTrackerStatus = (typeof OUTREACH_TRACKER_STATUSES)[number]

export function isJobTrackerStatus(value: unknown): value is JobTrackerStatus {
  return typeof value === 'string' && (JOB_TRACKER_STATUSES as readonly string[]).includes(value)
}

export function isOutreachTrackerStatus(value: unknown): value is OutreachTrackerStatus {
  return typeof value === 'string' && (OUTREACH_TRACKER_STATUSES as readonly string[]).includes(value)
}

/** Statuses that should nudge a 7-day follow-up when first set. */
export function jobStatusSuggestsFollowUp(status: JobTrackerStatus): boolean {
  return status === 'applied'
}

export function outreachStatusSuggestsFollowUp(status: OutreachTrackerStatus): boolean {
  return status === 'sent'
}

export const DEFAULT_FOLLOW_UP_DAYS = 7

/** ISO timestamp `days` from now (UTC), at local noon-ish via date-only + T12:00:00.000Z. */
export function defaultFollowUpAt(
  from: Date = new Date(),
  days: number = DEFAULT_FOLLOW_UP_DAYS,
): string {
  const next = new Date(from.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  next.setUTCHours(12, 0, 0, 0)
  return next.toISOString()
}

export function isFollowUpDue(
  followUpAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!followUpAt) return false
  const when = Date.parse(followUpAt)
  if (Number.isNaN(when)) return false
  return when <= now.getTime()
}

export type FollowUpItemKind = 'job' | 'outreach'

export interface FollowUpItem {
  kind: FollowUpItemKind
  id: string
  title: string
  company: string
  followUpAt: string
  href: string
}

export function countDueFollowUps(
  items: Array<{ follow_up_at?: string | null }>,
  now: Date = new Date(),
): number {
  return items.filter((item) => isFollowUpDue(item.follow_up_at, now)).length
}
