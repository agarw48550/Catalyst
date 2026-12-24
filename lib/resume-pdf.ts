/**
 * Unicode resume PDF export with Noto Sans, word wrap, and multi-page output.
 */
import 'regenerator-runtime/runtime'
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN_TOP = 54
const MARGIN_BOTTOM = 54
export type ResumePdfTemplate = 'classic' | 'compact' | 'modern'

const TEMPLATE_STYLE: Record<ResumePdfTemplate, { fontSize: number; lineHeight: number; marginX: number }> = {
  classic: { fontSize: 11, lineHeight: 15, marginX: 54 },
  compact: { fontSize: 10, lineHeight: 13, marginX: 42 },
  modern: { fontSize: 11, lineHeight: 16, marginX: 60 },
}

const FONT_FILES = [
  'NotoSans-Regular.ttf',
  'NotoSansDevanagari-Regular.ttf',
  'NotoSansArabic-Regular.ttf',
  'NotoSansTamil-Regular.ttf',
  'NotoSansOriya-Regular.ttf',
  'NotoSansSC-Regular.ttf',
] as const

type ScriptKind = 'latin' | 'devanagari' | 'arabic' | 'tamil' | 'oriya' | 'cjk' | 'other'

function scriptOf(char: string): ScriptKind {
  const code = char.codePointAt(0) ?? 0
  if (code >= 0x0900 && code <= 0x097f) return 'devanagari'
  if (code >= 0x0600 && code <= 0x06ff) return 'arabic'
  if (code >= 0x0b80 && code <= 0x0bff) return 'tamil'
  if (code >= 0x0b00 && code <= 0x0b7f) return 'oriya'
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return 'cjk'
  }
  return 'latin'
}

function fontIndexForScript(script: ScriptKind): number {
  switch (script) {
    case 'devanagari':
      return 1
    case 'arabic':
      return 2
    case 'tamil':
      return 3
    case 'oriya':
      return 4
    case 'cjk':
      return 5
    default:
      return 0
  }
}

/** Normalize punctuation so bullets/dashes render instead of falling back. */
export function normalizeResumeGlyphs(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013\u2212]/g, '–')
    .replace(/[\u2014\u2015]/g, '—')
    .replace(/[\u2022\u2023\u25E6\u2043]/g, '•')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
}

function wrapLine(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  if (!text) return ['']
  const words = text.split(/(\s+)/)
  const lines: string[] = []
  let current = ''

  const push = () => {
    if (current) lines.push(current)
    current = ''
  }

  for (const word of words) {
    if (!word) continue
    if (word === '\n') {
      push()
      continue
    }
    const candidate = current + word
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate
      continue
    }
    if (!current.trim()) {
      // Hard-break an oversized token.
      let chunk = ''
      for (const ch of word) {
        const next = chunk + ch
        if (chunk && font.widthOfTextAtSize(next, fontSize) > maxWidth) {
          lines.push(chunk)
          chunk = ch
        } else {
          chunk = next
        }
      }
      current = chunk
    } else {
      push()
      current = word.trimStart()
    }
  }
  push()
  return lines.length ? lines : ['']
}

async function loadFontBytes(fileName: string): Promise<Uint8Array> {
  // Keep this module browser-safe. Node-only fs/path imports break the Next webpack client bundle.
  const response = await fetch(`/fonts/${fileName}`)
  if (!response.ok) throw new Error(`Failed to load font ${fileName}`)
  return new Uint8Array(await response.arrayBuffer())
}

function pickFont(fonts: PDFFont[], text: string): PDFFont {
  const counts = [0, 0, 0, 0, 0, 0]
  for (const ch of text) {
    if (/\s/.test(ch)) continue
    counts[fontIndexForScript(scriptOf(ch))] += 1
  }
  let best = 0
  for (let i = 1; i < counts.length; i += 1) {
    if (counts[i] > counts[best]) best = i
  }
  return fonts[best] || fonts[0]
}

/**
 * Build a multi-page Unicode PDF. Long lines wrap; em/en dashes and bullets keep.
 */
export async function generateResumePdfBytes(
  text: string,
  template: ResumePdfTemplate = 'classic',
): Promise<Uint8Array> {
  const style = TEMPLATE_STYLE[template] || TEMPLATE_STYLE.classic
  const normalized = normalizeResumeGlyphs(text)
  const sourceLines = normalized.split('\n')

  const pdfDoc = await PDFDocument.create()
  pdfDoc.registerFontkit(fontkit)

  const fontBytes = await Promise.all(FONT_FILES.map((file) => loadFontBytes(file)))
  const fonts = await Promise.all(fontBytes.map((bytes) => pdfDoc.embedFont(bytes, { subset: true })))

  const maxWidth = PAGE_WIDTH - style.marginX * 2
  const wrapped: { text: string; font: PDFFont }[] = []
  for (const line of sourceLines) {
    const font = pickFont(fonts, line)
    for (const part of wrapLine(line, font, style.fontSize, maxWidth)) {
      wrapped.push({ text: part, font: pickFont(fonts, part) })
    }
  }
  if (wrapped.length === 0) wrapped.push({ text: '', font: fonts[0] })

  const linesPerPage = Math.max(1, Math.floor((PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM) / style.lineHeight))
  for (let offset = 0; offset < wrapped.length; offset += linesPerPage) {
    const pageLines = wrapped.slice(offset, offset + linesPerPage)
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    let y = PAGE_HEIGHT - MARGIN_TOP - style.fontSize
    for (const row of pageLines) {
      if (row.text) {
        page.drawText(row.text, {
          x: style.marginX,
          y,
          size: style.fontSize,
          font: row.font,
          color: rgb(0.12, 0.12, 0.12),
        })
      }
      y -= style.lineHeight
    }
  }

  return pdfDoc.save()
}

export async function resumePdfBlob(text: string, template: ResumePdfTemplate = 'classic'): Promise<Blob> {
  const bytes = await generateResumePdfBytes(text, template)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy], { type: 'application/pdf' })
}

/** @deprecated Kept for callers that still open a print HTML sheet. */
export function generateResumePdfHtml(opts: {
  tailoredResume: string
  atsScore?: number
  matchedSkills?: string[]
  missingSkills?: string[]
  summary?: string
  jobTitle?: string
  company?: string
}): string {
  const name = opts.tailoredResume.split('\n').find((line) => line.trim())?.trim() || 'Resume'
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${name}</title></head><body><pre style="white-space:pre-wrap;font-family:Noto Sans,sans-serif;">${opts.tailoredResume
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')}</pre></body></html>`
}
