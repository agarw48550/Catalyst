import type { JobPoll } from './poll'

/** Prefer body/title employment cues over a stale "internship" poll default. */
export function inferListingJobType(input: {
  title: string
  description?: string
  declared?: string | null
  pollKind?: string | null
}): string | null {
  const title = input.title || ''
  const hay = `${title} ${input.description || ''}`
  const declared = (input.declared || '').toLowerCase()
  const titleLooksIntern = /\b(?:intern(?:ship)?|trainee|attachment|shadowing)\b/i.test(title)
  const bodyLooksIntern = /\b(?:intern(?:ship)?|trainee|attachment|shadowing)\b/i.test(
    input.description || ''
  )
  const titleLooksFullRole =
    /\b(?:engineer|developer|scientist|analyst|manager|specialist|designer)\b/i.test(title) &&
    !titleLooksIntern
  const fullTime =
    (/\b(?:full[\s-]?time|permanent|experienced hire|mid[\s-]?senior|senior (?:engineer|developer|analyst|manager))\b/i.test(
      hay
    ) ||
      (titleLooksFullRole && !bodyLooksIntern && !titleLooksIntern)) &&
    !titleLooksIntern &&
    !(bodyLooksIntern && !/\b(?:full[\s-]?time|permanent)\b/i.test(hay))
  if (fullTime && (/\b(?:full[\s-]?time|permanent|experienced)\b/i.test(hay) || titleLooksFullRole)) {
    // Title is a regular role (e.g. DSO Information Systems Engineer) — not an internship.
    if (!titleLooksIntern) return 'full_time'
  }
  if (titleLooksIntern || bodyLooksIntern) return 'internship'
  if (declared.includes('intern')) {
    // Declared internship from a board/poll default but the copy reads permanent.
    if (/\b(?:full[\s-]?time|permanent)\b/i.test(hay) || (titleLooksFullRole && !titleLooksIntern)) {
      return 'full_time'
    }
    return 'internship'
  }
  if (declared.includes('full')) return 'full_time'
  if (declared.includes('part')) return 'part_time'
  if (declared.includes('contract')) return 'contract'
  if (input.pollKind === 'internship') return 'internship'
  if (input.pollKind === 'job') return 'full_time'
  return input.declared || null
}

/** Map an empty-state chip label back onto the poll for a re-run. */
export function applySuggestionToPoll(poll: JobPoll, suggestion: string): JobPoll {
  const label = suggestion.trim()
  if (/^try remote$/i.test(label)) {
    return { ...poll, workplace: 'remote', location: 'Remote' }
  }
  if (/broaden the location/i.test(label)) {
    return { ...poll, location: '', workplace: 'any' }
  }
  const wantsIntern = /\bintern(?:ship)?\b/i.test(label)
  const field = label
    .replace(/^(?:junior|entry level)\s+/i, '')
    .replace(/\s+intern(?:ship)?$/i, '')
    .trim()
  return {
    ...poll,
    field: field || poll.field,
    kind: wantsIntern ? 'internship' : poll.kind,
    experience: /junior|entry|intern/i.test(label) ? 'entry' : poll.experience || 'any',
  }
}
