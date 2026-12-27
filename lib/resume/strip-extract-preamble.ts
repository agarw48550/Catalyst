const PREAMBLE_LINE =
  /^(here is|here's|sure|okay|ok[,.]|extracted text|the extracted text|below is|input:|output:|the (pdf|image|resume)|this (pdf|image|resume)|i (can|will|have)|let me|as an ai)/i

const REASONING_BULLET =
  /^\s*([*-]|\d+[.)])\s*(input|output|the (pdf|image|resume)|this (is|looks)|contains|extracted)\b/i

function looksLikeResumeStart(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (/@/.test(trimmed) || /\+\d/.test(trimmed)) return true
  if (/^(experience|education|skills|projects|summary|contact)\b/i.test(trimmed)) return true
  if (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}$/.test(trimmed)) return true
  return false
}

/** Drop model reasoning that leaked in front of the extracted resume text. */
export function stripExtractPreamble(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  let start = 0

  while (start < lines.length) {
    const trimmed = lines[start]?.trim() ?? ''
    if (!trimmed) {
      start += 1
      continue
    }
    if (looksLikeResumeStart(trimmed)) break
    const lower = trimmed.toLowerCase()
    const leaked =
      PREAMBLE_LINE.test(lower) ||
      REASONING_BULLET.test(trimmed) ||
      /^\*\s+/.test(trimmed) ||
      (trimmed.length < 160 && /^(input|output|note|reasoning)\b/i.test(trimmed))
    if (!leaked) break
    start += 1
  }

  return lines.slice(start).join('\n').trim()
}
