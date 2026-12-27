import { looksLikePersonName } from '@/lib/resume/markdown-resume'
import { parseStructuredResume } from '@/lib/resume/parse-structured'

function localNameFromText(localText: string): string {
  const structured = parseStructuredResume(localText)
  const structuredName = structured.contact.fullName.trim()
  if (looksLikePersonName(structuredName)) return structuredName
  const first = localText
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean)
  if (first && looksLikePersonName(first)) return first
  const later = localText
    .split('\n')
    .map((line) => line.trim())
    .find((line) => looksLikePersonName(line))
  return later || ''
}

/** Keep a Canva-style header name when MinerU drops light text on a dark bar. */
export function mergeLocalNameIntoMineruText(mineruText: string, localText: string): string {
  const mineru = mineruText.trim()
  const localName = localNameFromText(localText)
  if (!localName) return mineru
  if (mineru.toLowerCase().includes(localName.toLowerCase())) return mineru
  return `${localName}\n${mineru}`.trim()
}
