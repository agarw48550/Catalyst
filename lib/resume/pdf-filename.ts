/** Build download filenames like `Jane-Doe-Resume.pdf` or `Jane-Doe-Acme-Resume.pdf`. */

function slugPart(value: string | null | undefined): string {
  const cleaned = (value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || 'Resume'
}

export function resumePdfFilename(opts: {
  name?: string | null
  company?: string | null
  tailored?: boolean
}): string {
  const name = slugPart(opts.name)
  if (opts.company?.trim()) {
    return `${name}-${slugPart(opts.company)}-Resume.pdf`
  }
  return `${name}-Resume.pdf`
}

/** Same slug rules as PDF: `Jane-Doe-Resume.docx`. */
export function resumeDocxFilename(opts: {
  name?: string | null
  company?: string | null
}): string {
  return resumePdfFilename(opts).replace(/\.pdf$/i, '.docx')
}

/** Best-effort name from the first non-empty resume line. */
export function guessResumeName(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/^#+\s*/, '')
    if (!trimmed) continue
    if (trimmed.includes('@')) continue
    if (/^(contact|experience|education|skills|summary)\b/i.test(trimmed)) continue
    return trimmed.slice(0, 80)
  }
  return 'Resume'
}
