export const SAVED_JOB_IDLE_DAYS = 60

const MS_PER_DAY = 24 * 60 * 60 * 1000

export function savedJobCutoff(now = new Date()): Date {
  return new Date(now.getTime() - SAVED_JOB_IDLE_DAYS * MS_PER_DAY)
}

export function isSavedJobActive(updatedAt: string | null | undefined, now = new Date()): boolean {
  if (!updatedAt) return true
  const stamp = new Date(updatedAt)
  if (Number.isNaN(stamp.getTime())) return true
  return stamp >= savedJobCutoff(now)
}
