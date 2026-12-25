export type ResumeVersion = {
  id: string
  text: string
  label: string
  savedAt: string
}

const MAX_VERSIONS = 12

function storageKey(scope: string) {
  return `catalyst-resume-versions:${scope}`
}

function draftKey(scope: string) {
  return `catalyst-resume-draft:${scope}`
}

function readVersions(scope: string): ResumeVersion[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(storageKey(scope))
    if (!raw) return []
    const parsed = JSON.parse(raw) as ResumeVersion[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeVersions(scope: string, versions: ResumeVersion[]) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(storageKey(scope), JSON.stringify(versions.slice(0, MAX_VERSIONS)))
}

export function listResumeVersions(scope: string): ResumeVersion[] {
  return readVersions(scope)
}

export function pushResumeVersion(scope: string, text: string, label: string): ResumeVersion[] {
  const trimmed = text.trim()
  if (!trimmed) return readVersions(scope)
  const existing = readVersions(scope)
  if (existing[0]?.text === trimmed) return existing
  const next: ResumeVersion = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text: trimmed,
    label,
    savedAt: new Date().toISOString(),
  }
  const versions = [next, ...existing].slice(0, MAX_VERSIONS)
  writeVersions(scope, versions)
  return versions
}

export function persistResumeDraft(scope: string, text: string) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(draftKey(scope), text)
}

export function loadResumeDraft(scope: string): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(draftKey(scope))
}

export function clearResumeDraft(scope: string) {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(draftKey(scope))
}

function reviewKey(scope: string) {
  return `catalyst-resume-review:${scope}`
}

/** Persist the last successful resume review for an application (local only). */
export function persistResumeReview(scope: string, review: unknown) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(reviewKey(scope), JSON.stringify(review))
  } catch {
    // Quota / private mode — ignore
  }
}

export function loadResumeReview<T = unknown>(scope: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(reviewKey(scope))
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function clearResumeReview(scope: string) {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(reviewKey(scope))
}

export type PersistedTailorSession = {
  jobId?: string | null
  sourceResumeText: string
  result: unknown
  changes: unknown
  tailoredDraft: string
  savedAt: string
}

function tailorSessionKey(scope: string) {
  return `catalyst-resume-tailor-session:${scope}`
}

function tailorJobKey(scope: string) {
  return `catalyst-resume-tailor-job:${scope}`
}

/** Persist pending tailor result + card choices so reload does not lose them. */
export function persistTailorSession(scope: string, session: PersistedTailorSession) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      tailorSessionKey(scope),
      JSON.stringify({ ...session, savedAt: session.savedAt || new Date().toISOString() }),
    )
  } catch {
    // Quota / private mode — ignore
  }
}

export function loadTailorSession<T = PersistedTailorSession>(scope: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(tailorSessionKey(scope))
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function clearTailorSession(scope: string) {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(tailorSessionKey(scope))
  window.localStorage.removeItem(tailorJobKey(scope))
}

export function persistTailorJobId(scope: string, jobId: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(tailorJobKey(scope), jobId)
  } catch {
    // ignore
  }
}

export function loadTailorJobId(scope: string): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(tailorJobKey(scope))
}
