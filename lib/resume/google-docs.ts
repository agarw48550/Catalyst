/**
 * Phase 1: import Google Docs shared as "anyone with the link"
 * via the public export endpoints (no OAuth).
 */

const DOC_ID_RE =
  /(?:docs\.google\.com\/document\/d\/|drive\.google\.com\/file\/d\/)([a-zA-Z0-9_-]+)/i

export function extractGoogleDocId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim()
  if (!trimmed) return null
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed) && !trimmed.includes('/')) return trimmed
  const match = trimmed.match(DOC_ID_RE)
  return match?.[1] || null
}

export function googleDocExportUrl(docId: string, format: 'txt' | 'pdf'): string {
  return `https://docs.google.com/document/d/${encodeURIComponent(docId)}/export?format=${format}`
}

export function looksLikeGoogleLoginHtml(body: string): boolean {
  const sample = body.slice(0, 4000).toLowerCase()
  return (
    sample.includes('accounts.google.com') ||
    sample.includes('sign in') ||
    sample.includes('signin') ||
    sample.includes('serviceLogin'.toLowerCase()) ||
    (sample.includes('<!doctype html') && sample.includes('google') && !sample.includes('application/pdf'))
  )
}

export type GoogleDocImportResult =
  | { ok: true; text: string; docId: string; source: 'txt' | 'pdf' }
  | { ok: false; code: 'INVALID_GOOGLE_DOC_URL' | 'GOOGLE_DOC_NOT_SHARED' | 'GOOGLE_DOC_IMPORT_FAILED'; message: string }

export async function importGoogleDocByLink(
  urlOrId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleDocImportResult> {
  const docId = extractGoogleDocId(urlOrId)
  if (!docId) {
    return {
      ok: false,
      code: 'INVALID_GOOGLE_DOC_URL',
      message: 'Paste a Google Docs link (docs.google.com/document/...).',
    }
  }

  try {
    const { safeFetch } = await import('@/lib/security/safe-fetch')
    const txtResponse = await safeFetch(googleDocExportUrl(docId, 'txt'), {
      fetchImpl,
      timeoutMs: 12_000,
      maxBytes: 500_000,
      headers: { Accept: 'text/plain,*/*' },
    })

    if (txtResponse.status === 401 || txtResponse.status === 403) {
      return {
        ok: false,
        code: 'GOOGLE_DOC_NOT_SHARED',
        message: 'This Google Doc is not shared. Set sharing to “Anyone with the link can view”, then try again.',
      }
    }

    const contentType = (txtResponse.headers.get('content-type') || '').toLowerCase()
    const txtBody = await txtResponse.text()

    if (
      !txtResponse.ok ||
      contentType.includes('text/html') ||
      looksLikeGoogleLoginHtml(txtBody)
    ) {
      return {
        ok: false,
        code: 'GOOGLE_DOC_NOT_SHARED',
        message: 'This Google Doc is not shared. Set sharing to “Anyone with the link can view”, then try again.',
      }
    }

    const text = txtBody.replace(/^\uFEFF/, '').trim()
    if (!text) {
      return {
        ok: false,
        code: 'GOOGLE_DOC_IMPORT_FAILED',
        message: 'The Google Doc exported successfully but had no text.',
      }
    }

    return { ok: true, text, docId, source: 'txt' }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to import Google Doc'
    return { ok: false, code: 'GOOGLE_DOC_IMPORT_FAILED', message }
  }
}
