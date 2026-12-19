/** Recent + suggested Find searches for the signed-in dashboard. */

export const RECENT_SEARCHES_KEY = 'catalyst-recent-searches'
export const JOB_PREFS_KEY = 'catalyst-job-preferences'

export interface DashboardSearchChip {
  field: string
  location: string
  kind: 'job' | 'internship'
}

const DEFAULT_SUGGESTIONS: DashboardSearchChip[] = [
  { field: 'Data analyst', location: 'Remote', kind: 'internship' },
  { field: 'Software engineering', location: 'India', kind: 'internship' },
  { field: 'Product design', location: 'Singapore', kind: 'internship' },
]

function cleanChip(value: unknown): DashboardSearchChip | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const field = String(record.field || '').trim().slice(0, 120)
  if (field.length < 2) return null
  const location = String(record.location || '').trim().slice(0, 80)
  const kind = record.kind === 'job' ? 'job' : 'internship'
  return { field, location, kind }
}

export function readRecentSearches(storage?: Storage | null): DashboardSearchChip[] {
  if (!storage) return []
  try {
    const raw = JSON.parse(storage.getItem(RECENT_SEARCHES_KEY) || '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw.map(cleanChip).filter((chip): chip is DashboardSearchChip => Boolean(chip)).slice(0, 5)
  } catch {
    return []
  }
}

export function pushRecentSearch(entry: DashboardSearchChip, storage?: Storage | null): void {
  if (!storage) return
  const next = cleanChip(entry)
  if (!next) return
  const existing = readRecentSearches(storage).filter(
    (chip) =>
      chip.field.toLowerCase() !== next.field.toLowerCase() ||
      chip.location.toLowerCase() !== next.location.toLowerCase()
  )
  storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([next, ...existing].slice(0, 5)))
}

export function readPreferredLocation(storage?: Storage | null): string {
  if (!storage) return ''
  try {
    const saved = JSON.parse(storage.getItem(JOB_PREFS_KEY) || '') as { location?: string }
    return String(saved.location || '').trim()
  } catch {
    return ''
  }
}

/** Build a few suggested Find chips from prefs, recent history, and saved job titles. */
export function buildSuggestedSearches(input: {
  preferredLocation?: string
  recent?: DashboardSearchChip[]
  jobTitles?: string[]
}): DashboardSearchChip[] {
  const location = (input.preferredLocation || '').trim() || 'Remote'
  const fromTitles = (input.jobTitles || [])
    .map((title) => title.replace(/\s*[|·].*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim())
    .filter((title) => title.length >= 2)
    .slice(0, 2)
    .map((field) => ({ field, location, kind: 'internship' as const }))

  const seeded = [
    ...fromTitles,
    ...DEFAULT_SUGGESTIONS.map((chip) => ({
      ...chip,
      location: location === 'Remote' ? chip.location : location,
    })),
  ]

  const recentKeys = new Set(
    (input.recent || []).map((chip) => `${chip.field.toLowerCase()}|${chip.location.toLowerCase()}`)
  )
  const seen = new Set<string>()
  const out: DashboardSearchChip[] = []
  for (const chip of seeded) {
    const key = `${chip.field.toLowerCase()}|${chip.location.toLowerCase()}`
    if (seen.has(key) || recentKeys.has(key)) continue
    seen.add(key)
    out.push(chip)
    if (out.length >= 3) break
  }
  return out
}

export function findSearchHref(chip: DashboardSearchChip): string {
  const params = new URLSearchParams()
  params.set('field', chip.field)
  if (chip.location) params.set('location', chip.location)
  if (chip.kind) params.set('kind', chip.kind)
  return `/dashboard/find?${params.toString()}`
}

export function chipLabel(chip: DashboardSearchChip): string {
  return chip.location ? `${chip.field} · ${chip.location}` : chip.field
}
