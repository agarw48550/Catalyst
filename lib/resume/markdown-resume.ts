import { sanitizeResumeContacts } from '@/lib/resume/sanitize-resume-contacts'

/**
 * Turn MinerU markdown into resume text the builder, tailor tools, and
 * heuristic structurer already understand: headings, bullets, and contact lines.
 */
export function markdownToResumeText(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []

  for (const raw of lines) {
    let line = raw.replace(/\t/g, '  ')
    if (/^\s*```/.test(line)) continue
    if (/^\s*\|?\s*:?-{3,}/.test(line) && line.includes('|')) continue

    if (line.includes('|') && /^\s*\|/.test(line)) {
      const cells = line
        .split('|')
        .map((cell) => cell.trim())
        .filter(Boolean)
      line = cells.join(' · ')
    }

    line = line.replace(/!\[[^\]]*]\([^)]+\)/g, '')
    line = line.replace(/\[([^\]]+)]\([^)]+\)/g, '$1')
    line = line.replace(/\\([\\`*_{}[\]()#+\-.!|>])/g, '$1')
    line = line.replace(/^\s{0,3}#{1,6}\s+/, '')
    line = line.replace(/^\s{0,3}>\s?/, '')
    line = line.replace(/(\*\*|__)(.*?)\1/g, '$2')
    line = line.replace(/(\*|_)(.*?)\1/g, '$2')
    line = line.replace(/`([^`]+)`/g, '$1')
    line = line.replace(/^\s*[-*+]\s+/, '- ')
    line = line.replace(/^\s*\d+[.)]\s+/, '- ')
    line = line.replace(/<\/?[^>]+>/g, '')
    line = line.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    out.push(line.replace(/[ \t]+$/g, ''))
  }

  const text = out
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()

  return sanitizeResumeContacts(promoteLikelyName(text))
}

export function looksLikePersonName(line: string): boolean {
  if (!/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}$/.test(line)) return false
  return !/\b(delhi|mumbai|bengaluru|bangalore|chennai|kolkata|hyderabad|india|school|college|university)\b/i.test(line)
}

function promoteLikelyName(text: string): string {
  const lines = text.split('\n')
  const first = lines.find((line) => line.trim())?.trim() || ''
  if (first && !/^(contact|resume|curriculum vitae)$/i.test(first) && !first.includes('@')) {
    return text
  }
  const nameLine = lines.find((line) => looksLikePersonName(line.trim()))
  if (!nameLine) return text
  const name = nameLine.trim()
  const rest = lines.filter((line) => line.trim() !== name)
  return [name, ...rest].join('\n').trim()
}
