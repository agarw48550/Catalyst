/**
 * Phase 2 resume import / write-back feature flags and credential checks.
 * Flags default OFF. Ayaan adds OAuth keys in Vercel when ready — agents do not.
 */

export type Phase2Env = Record<string, string | undefined>

export function envFlagOn(value: string | undefined | null): boolean {
  return /^(1|true|yes)$/i.test((value || '').trim())
}

/** Public Canva import UI + API (still needs OAuth for private designs). */
export function isCanvaImportEnabled(env: Phase2Env = process.env): boolean {
  return envFlagOn(env.NEXT_PUBLIC_RESUME_CANVA_IMPORT_ENABLED)
}

/** Write tailored text back to Google Docs via OAuth. */
export function isDocsWritebackEnabled(env: Phase2Env = process.env): boolean {
  return envFlagOn(env.NEXT_PUBLIC_RESUME_DOCS_WRITEBACK_ENABLED)
}

/** Write / autofill Canva designs via Canva Connect OAuth. */
export function isCanvaWritebackEnabled(env: Phase2Env = process.env): boolean {
  return envFlagOn(env.NEXT_PUBLIC_RESUME_CANVA_WRITEBACK_ENABLED)
}

export function googleDocsOAuthConfigured(env: Phase2Env = process.env): boolean {
  return Boolean(
    env.GOOGLE_DOCS_CLIENT_ID?.trim() &&
      env.GOOGLE_DOCS_CLIENT_SECRET?.trim() &&
      (env.GOOGLE_DOCS_REDIRECT_URI?.trim() || env.NEXT_PUBLIC_APP_URL?.trim())
  )
}

export function canvaOAuthConfigured(env: Phase2Env = process.env): boolean {
  return Boolean(
    env.CANVA_CLIENT_ID?.trim() &&
      env.CANVA_CLIENT_SECRET?.trim() &&
      (env.CANVA_REDIRECT_URI?.trim() || env.NEXT_PUBLIC_APP_URL?.trim())
  )
}

/** Exact keys Ayaan must set for Phase 2 (never invent values in the repo). */
export const PHASE2_OPTIONAL_KEYS = {
  flags: [
    'NEXT_PUBLIC_RESUME_CANVA_IMPORT_ENABLED',
    'NEXT_PUBLIC_RESUME_DOCS_WRITEBACK_ENABLED',
    'NEXT_PUBLIC_RESUME_CANVA_WRITEBACK_ENABLED',
  ],
  googleDocs: [
    'GOOGLE_DOCS_CLIENT_ID',
    'GOOGLE_DOCS_CLIENT_SECRET',
    'GOOGLE_DOCS_REDIRECT_URI',
  ],
  canva: ['CANVA_CLIENT_ID', 'CANVA_CLIENT_SECRET', 'CANVA_REDIRECT_URI'],
  gmailSend: [
    'NEXT_PUBLIC_GMAIL_SEND_ENABLED',
    'GOOGLE_GMAIL_CLIENT_ID',
    'GOOGLE_GMAIL_CLIENT_SECRET',
    'GOOGLE_GMAIL_REDIRECT_URI',
    'GMAIL_TOKEN_ENCRYPTION_KEY',
  ],
} as const
