const DOC_ID_RE =
  /(?:docs\.google\.com\/document\/d\/|drive\.google\.com\/file\/d\/)([a-zA-Z0-9_-]+)/i

/** Client-safe Google Doc / Drive file id parser. Does not fetch remote pages. */
export function extractGoogleDocId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim()
  if (!trimmed) return null
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed) && !trimmed.includes('/')) return trimmed
  const match = trimmed.match(DOC_ID_RE)
  return match?.[1] || null
}
