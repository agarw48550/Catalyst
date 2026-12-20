import type { ResumeOutputLanguage } from '@/lib/validations'

/** Tool / internal XML tags that sometimes leak into Live API transcript text. */
const LIVE_TOOL_XML_TAGS = [
  'metadata',
  'tool',
  'tool_call',
  'function_call',
  'invoke',
  'parameters',
  'parameter',
  'thinking',
] as const

function stripTaggedBlocks(text: string, tag: string): string {
  const block = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*/\\s*${tag}\\s*>`, 'gi')
  return text.replace(block, '')
}

function stripOrphanToolTags(text: string): string {
  let out = text
  for (const tag of LIVE_TOOL_XML_TAGS) {
    const open = new RegExp(`<\\s*${tag}\\b[^>]*/?>`, 'gi')
    const close = new RegExp(`<\\s*/\\s*${tag}\\s*>`, 'gi')
    out = out.replace(open, '').replace(close, '')
  }
  return out
}

/**
 * Remove `<metadata>...</metadata>` and similar tool XML from live transcript chunks.
 */
export function stripLiveTranscriptToolXml(text: string): string {
  if (!text) return text
  let out = text
  for (const tag of LIVE_TOOL_XML_TAGS) {
    out = stripTaggedBlocks(out, tag)
  }
  out = stripOrphanToolTags(out)
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

type ScriptFilter = 'devanagari' | 'odia' | 'tamil' | 'arabic' | null

const SCRIPT_BY_LANGUAGE: Partial<Record<ResumeOutputLanguage, ScriptFilter>> = {
  hi: 'devanagari',
  mr: 'devanagari',
  or: 'odia',
  ta: 'tamil',
  ar: 'arabic',
}

function codePoint(ch: string): number {
  return ch.codePointAt(0) ?? 0
}

function isLatinLetter(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)
}

function isAsciiDigit(code: number): boolean {
  return code >= 0x30 && code <= 0x39
}

function isCommonPunctuation(code: number): boolean {
  if (code <= 0x7e && (code < 0x30 || (code > 0x39 && code < 0x41) || (code > 0x5a && code < 0x61) || code > 0x7a)) {
    if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) return true
    if (code >= 0x21 && code <= 0x2f) return true
    if (code >= 0x3a && code <= 0x40) return true
    if (code >= 0x5b && code <= 0x60) return true
    if (code >= 0x7b && code <= 0x7e) return true
  }
  if (code >= 0x2000 && code <= 0x206f) return true
  if (code >= 0x2e80 && code <= 0x2eff) return true // CJK punct (names like "Li")
  return false
}

function isInScript(code: number, script: ScriptFilter): boolean {
  switch (script) {
    case 'devanagari':
      return (code >= 0x0900 && code <= 0x097f) || (code >= 0xa8e0 && code <= 0xa8ff)
    case 'odia':
      return code >= 0x0b00 && code <= 0x0b7f
    case 'tamil':
      return code >= 0x0b80 && code <= 0x0bff
    case 'arabic':
      return (
        (code >= 0x0600 && code <= 0x06ff)
        || (code >= 0x0750 && code <= 0x077f)
        || (code >= 0x08a0 && code <= 0x08ff)
        || (code >= 0xfb50 && code <= 0xfdff)
        || (code >= 0xfe70 && code <= 0xfeff)
      )
    default:
      return true
  }
}

/**
 * Drop characters outside the expected script for Odia, Tamil, Hindi/Marathi (Devanagari), and Arabic.
 * Keeps Latin letters (names), digits, and common punctuation.
 */
export function filterLiveTranscriptScript(text: string, language: ResumeOutputLanguage): string {
  const script = SCRIPT_BY_LANGUAGE[language] ?? null
  if (!script || !text) return text

  const chars = [...text]
  const kept: string[] = []
  for (const ch of chars) {
    const code = codePoint(ch)
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      kept.push(ch)
      continue
    }
    if (isLatinLetter(code) || isAsciiDigit(code) || isCommonPunctuation(code)) {
      kept.push(ch)
      continue
    }
    if (isInScript(code, script)) {
      kept.push(ch)
    }
  }
  return kept.join('').replace(/[ \t]+/g, ' ').trim()
}

export function sanitizeLiveTranscriptChunk(text: string, language: ResumeOutputLanguage): string {
  return filterLiveTranscriptScript(stripLiveTranscriptToolXml(text), language)
}