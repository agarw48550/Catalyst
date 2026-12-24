/**
 * Structured location / kind widen notes — English is for logs only;
 * clients translate via `jobs.widen.*` keys.
 */
export type JobWidenNoteType =
  | 'searching_near'
  | 'no_jobs_radius'
  | 'no_jobs_district'
  | 'no_jobs_state'
  | 'no_jobs_country'
  | 'nearest_km'
  | 'nearby_around'
  | 'nearby_generic'
  | 'partial_city'
  | 'include_remote'
  | 'internship_entry'

export interface JobWidenNote {
  type: JobWidenNoteType
  /** Original search place (village / city typed by the user). */
  place?: string
  /** Area shown after widening (district, state, country, nearby city). */
  scope?: string
  count?: number
  km?: number
}

export function formatWidenNoteEnglish(note: JobWidenNote): string {
  const place = note.place || 'here'
  const scope = note.scope || ''
  switch (note.type) {
    case 'searching_near':
      return scope ? `Searching near ${place} (${scope})` : `Searching near ${place}`
    case 'no_jobs_radius':
      return `No jobs in ${place}; showing roles within about ${note.km ?? 80} km`
    case 'no_jobs_district':
      return `No jobs in ${place}; showing roles in ${scope}`
    case 'no_jobs_state':
      return `No jobs listed in ${place}; showing ${scope}`
    case 'no_jobs_country':
      return `No jobs near ${place}; showing roles across ${scope}`
    case 'nearest_km':
      return `No jobs in ${place}; nearest roles are in ${scope}, ${note.km ?? 0} km away`
    case 'nearby_around':
      return `No jobs in ${place}; showing nearby roles around ${scope}`
    case 'nearby_generic':
      return `No jobs in ${place}; showing nearby roles`
    case 'partial_city': {
      const n = note.count ?? 0
      return `Only ${n} role${n === 1 ? '' : 's'} in ${place}; showing more across ${scope}`
    }
    case 'include_remote':
      return `No local roles near ${place}; including remote roles open to ${scope}`
    case 'internship_entry':
      return 'Few public internships matched; showing entry-level and junior roles instead'
    default:
      return ''
  }
}

export function formatWidenNotesEnglish(notes: JobWidenNote[] | null | undefined): string | null {
  if (!notes || notes.length === 0) return null
  const parts = notes
    .map((note) => formatWidenNoteEnglish(note).trim().replace(/[.。]\s*$/, ''))
    .filter(Boolean)
  if (parts.length === 0) return null
  return `${parts.join('. ')}.`
}

const WIDEN_KEY: Record<JobWidenNoteType, string> = {
  searching_near: 'jobs.widen.searching_near',
  no_jobs_radius: 'jobs.widen.no_jobs_radius',
  no_jobs_district: 'jobs.widen.no_jobs_district',
  no_jobs_state: 'jobs.widen.no_jobs_state',
  no_jobs_country: 'jobs.widen.no_jobs_country',
  nearest_km: 'jobs.widen.nearest_km',
  nearby_around: 'jobs.widen.nearby_around',
  nearby_generic: 'jobs.widen.nearby_generic',
  partial_city: 'jobs.widen.partial_city',
  include_remote: 'jobs.widen.include_remote',
  internship_entry: 'jobs.widen.internship_entry',
}

/** Translate one structured note with a `t(key)` lookup and `{var}` templates. */
export function translateWidenNote(
  note: JobWidenNote,
  t: (key: string) => string,
  fill: (template: string, vars: Record<string, string>) => string = (template, vars) =>
    template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
): string {
  const key =
    note.type === 'partial_city' && (note.count ?? 0) === 1
      ? 'jobs.widen.partial_city_one'
      : WIDEN_KEY[note.type]
  const template = t(key)
  if (!template || template === key) return formatWidenNoteEnglish(note)
  return fill(template, {
    place: note.place || '',
    scope: note.scope || '',
    count: note.count != null ? String(note.count) : '',
    km: note.km != null ? String(note.km) : '',
  }).trim()
}

export function translateWidenNotes(
  notes: JobWidenNote[] | null | undefined,
  t: (key: string) => string,
  fill?: (template: string, vars: Record<string, string>) => string
): string | null {
  if (!notes || notes.length === 0) return null
  const parts = notes
    .map((note) => translateWidenNote(note, t, fill).replace(/[.。]\s*$/, ''))
    .filter(Boolean)
  if (parts.length === 0) return null
  return `${parts.join('. ')}.`
}
