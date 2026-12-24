export const COLD_EMAIL_LOCAL_PREFIX = 'catalyst.coldEmailDraft.v1:'

export interface ColdEmailDraft {
  companyKey: string
  company: string
  toAddress: string
  subject: string
  body: string
  contactPage?: string | null
  interests?: string | null
  evidenceUrl?: string | null
  resumeApplicationId?: string | null
  resumeAttached: boolean
  updatedAt: string
}

export interface ColdEmailSuggestion {
  id: string
  checklistItem: string
  severity: 'info' | 'warn' | 'error'
  message: string
  /** Optional replacement text for subject or body when the student accepts. */
  field?: 'subject' | 'body' | null
  replacement?: string | null
}

export function companyKeyFromName(company: string): string {
  return company
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'new-draft'
}

export function localDraftKey(companyKey: string): string {
  return `${COLD_EMAIL_LOCAL_PREFIX}${companyKey}`
}

export function readLocalDraft(companyKey: string, storage?: Storage | null): ColdEmailDraft | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(localDraftKey(companyKey))
    if (!raw) return null
    const parsed = JSON.parse(raw) as ColdEmailDraft
    if (!parsed || typeof parsed.company !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

export function writeLocalDraft(draft: ColdEmailDraft, storage?: Storage | null): void {
  if (!storage) return
  try {
    storage.setItem(localDraftKey(draft.companyKey), JSON.stringify(draft))
  } catch {
    // private mode / quota
  }
}

export function deleteLocalDraft(companyKey: string, storage?: Storage | null): void {
  if (!storage) return
  try {
    storage.removeItem(localDraftKey(companyKey))
  } catch {
    // private mode
  }
}

export function listLocalDraftKeys(storage?: Storage | null): string[] {
  if (!storage) return []
  const keys: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key?.startsWith(COLD_EMAIL_LOCAL_PREFIX)) {
      keys.push(key.slice(COLD_EMAIL_LOCAL_PREFIX.length))
    }
  }
  return keys
}

/** Remove every cold-email draft from device storage (call on sign-out). */
export function clearColdEmailLocalDrafts(storage?: Storage | null): void {
  if (!storage) return
  const keys = listLocalDraftKeys(storage)
  for (const companyKey of keys) {
    deleteLocalDraft(companyKey, storage)
  }
}

export function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length
}

export function gmailComposeUrl(input: {
  to?: string
  subject?: string
  body?: string
}): string {
  const params = new URLSearchParams()
  if (input.to?.trim()) params.set('to', input.to.trim())
  if (input.subject?.trim()) params.set('su', input.subject.trim())
  if (input.body?.trim()) params.set('body', input.body.trim())
  return `https://mail.google.com/mail/?view=cm&fs=1&${params.toString()}`
}

export function mailtoComposeUrl(input: {
  to?: string
  subject?: string
  body?: string
}): string {
  const to = (input.to || '').trim()
  const params = new URLSearchParams()
  if (input.subject?.trim()) params.set('subject', input.subject.trim())
  if (input.body?.trim()) params.set('body', input.body.trim())
  const query = params.toString()
  return `mailto:${encodeURIComponent(to)}${query ? `?${query}` : ''}`
}

/** Feature flag for Gmail API send (sensitive scope). Default off. */
export function isGmailSendEnabled(
  env: { NEXT_PUBLIC_GMAIL_SEND_ENABLED?: string | undefined } = process.env as {
    NEXT_PUBLIC_GMAIL_SEND_ENABLED?: string
  }
): boolean {
  return /^(1|true|yes)$/i.test(env.NEXT_PUBLIC_GMAIL_SEND_ENABLED || '')
}

export const COLD_EMAIL_CHECKLIST = [
  {
    id: 'subject',
    title: 'Specific subject',
    detail: 'Name the ask (work attachment / shadowing) and the company.',
  },
  {
    id: 'who',
    title: 'Who you are',
    detail: 'Age, school, and year/level in one clear line.',
  },
  {
    id: 'why',
    title: 'Why this company',
    detail: 'One concrete reason tied to their work or past school programmes.',
  },
  {
    id: 'ask',
    title: 'What you are asking',
    detail: 'Dates, length (1–8 weeks), unpaid shadowing is fine to say.',
  },
  {
    id: 'bring',
    title: 'What you bring',
    detail: 'A short skill or project — no exaggeration.',
  },
  {
    id: 'close',
    title: 'Polite close',
    detail: 'Availability + thanks. Keep the whole note under ~150 words.',
  },
  {
    id: 'resume',
    title: 'Resume',
    detail: 'Attach or link your resume before you send.',
  },
] as const
