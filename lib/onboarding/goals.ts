/** Goal-based onboarding options after first sign-in. */

export const ONBOARDING_GOALS = ['internship', 'job', 'reach_out', 'resume'] as const

export type OnboardingGoal = (typeof ONBOARDING_GOALS)[number]

export function isOnboardingGoal(value: unknown): value is OnboardingGoal {
  return typeof value === 'string' && (ONBOARDING_GOALS as readonly string[]).includes(value)
}

/** Under-18 defaults to company reach-out; adults default to internship. */
export function defaultOnboardingGoal(age: number | null): OnboardingGoal {
  if (age != null && age < 18) return 'reach_out'
  return 'internship'
}

export function onboardingDestination(goal: OnboardingGoal): {
  href: string
  resultMode?: 'listings' | 'reach_out'
  kind?: 'job' | 'internship'
} {
  switch (goal) {
    case 'reach_out':
      return { href: '/dashboard/find', resultMode: 'reach_out', kind: 'internship' }
    case 'job':
      return { href: '/dashboard/find', resultMode: 'listings', kind: 'job' }
    case 'resume':
      return { href: '/dashboard/resume' }
    case 'internship':
    default:
      return { href: '/dashboard/find', resultMode: 'listings', kind: 'internship' }
  }
}

export function isOnboardingDone(row: {
  completed_at?: string | null
  skipped_at?: string | null
} | null): boolean {
  if (!row) return false
  return Boolean(row.completed_at || row.skipped_at)
}
