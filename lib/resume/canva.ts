/** Parse Canva design URLs. Full import needs Canva Connect OAuth (Phase 2). */

const CANVA_DESIGN_RE =
  /(?:canva\.com\/design\/)([A-Za-z0-9_-]+)/i

export function extractCanvaDesignId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim()
  if (!trimmed) return null
  if (/^[A-Za-z0-9_-]{10,}$/.test(trimmed) && !trimmed.includes('/')) return trimmed
  const match = trimmed.match(CANVA_DESIGN_RE)
  return match?.[1] || null
}

export function looksLikeCanvaUrl(value: string): boolean {
  return /canva\.com\/design\//i.test(value.trim())
}

export type CanvaImportResult =
  | { ok: true; text: string; designId: string }
  | {
      ok: false
      code:
        | 'INVALID_CANVA_URL'
        | 'CANVA_IMPORT_DISABLED'
        | 'CANVA_OAUTH_REQUIRED'
        | 'CANVA_IMPORT_FAILED'
      message: string
    }

/**
 * Phase 2 gate: without Canva Connect OAuth we cannot read private designs.
 * This helper validates the URL and returns a clear OAuth-required result.
 */
export function prepareCanvaImport(
  urlOrId: string,
  options: { enabled: boolean; oauthConfigured: boolean }
): CanvaImportResult {
  if (!options.enabled) {
    return {
      ok: false,
      code: 'CANVA_IMPORT_DISABLED',
      message:
        'Canva import is off. Turn on NEXT_PUBLIC_RESUME_CANVA_IMPORT_ENABLED after Canva OAuth is ready.',
    }
  }
  const designId = extractCanvaDesignId(urlOrId)
  if (!designId) {
    return {
      ok: false,
      code: 'INVALID_CANVA_URL',
      message: 'Paste a Canva design link (canva.com/design/…).',
    }
  }
  if (!options.oauthConfigured) {
    return {
      ok: false,
      code: 'CANVA_OAUTH_REQUIRED',
      message:
        'Canva import needs Canva Connect OAuth. Add CANVA_CLIENT_ID, CANVA_CLIENT_SECRET, and CANVA_REDIRECT_URI, then connect your Canva account. Until then, export the design as PDF and upload it.',
    }
  }
  // OAuth client present but token exchange / design export not wired yet.
  return {
    ok: false,
    code: 'CANVA_OAUTH_REQUIRED',
    message:
      'Canva OAuth keys are present, but Connect token exchange is not wired yet. Export PDF for now, or finish the OAuth callback flow.',
  }
}
