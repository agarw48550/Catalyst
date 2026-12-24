/**
 * Unicode resume PDF export with Noto Sans, word wrap, and multi-page output.
 */
import 'regenerator-runtime/runtime'
import { PDFDocument, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN_TOP = 54
const MARGIN_BOTTOM = 54
export type ResumePdfTemplate = 'classic' | 'compact' | 'modern'

const TEMPLATE_STYLE: Record<
  ResumePdfTemplate,
  { fontSize: number; lineHeight: number; marginX: number; nameSize: number; sectionSize: number }
> = {
  classic: { fontSize: 11, lineHeight: 15, marginX: 54, nameSize: 14, sectionSize: 11 },
  compact: { fontSize: 9.5, lineHeight: 12, marginX: 36, nameSize: 11, sectionSize: 10 },
  modern: { fontSize: 11, lineHeight: 16, marginX: 60, nameSize: 15, sectionSize: 11 },
}

const BODY_COLOR = rgb(0.12, 0.12, 0.12)
const RULE_GRAY = rgb(0.38, 0.38, 0.38)
/** Muted teal for modern accent rules only; body text stays near-black for ATS. */
const ACCENT_TEAL = rgb(0.12, 0.35, 0.32)

const FONT_FILES = [
  'NotoSans-Regular.ttf',
  'NotoSansDevanagari-Regular.ttf',
  'NotoSansArabic-Regular.ttf',
  'NotoSansTamil-Regular.ttf',
  'NotoSansOriya-Regular.ttf',
  'NotoSansSC-Regular.ttf',
] as const

const SECTION_HEADING_RE =
  /^(EXPERIENCE|EDUCATION|SKILLS|SUMMARY|PROJECTS|CERTIFICATIONS|AWARDS|LANGUAGES|VOLUNTEERING|ACTIVITIES|CONTACT|WORK EXPERIENCE|PROFESSIONAL SUMMARY)\b/i

type LineKind = 'blank' | 'name' | 'header' | 'section' | 'body'
type ScriptKind = 'latin' | 'devanagari' | 'arabic' | 'tamil' | 'oriya' | 'cjk' | 'other'

type FlowEntry = {
  height: number
  draw: (page: PDFPage, baselineY: number) => void
}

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

function looksLikeEmailOrPhone(line: string): boolean {
  const t = line.trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return true
  if (/@/.test(t) && /\./.test(t)) return true
  const digits = t.replace(/\D/g, '')
  if (digits.length >= 7 && digits.length / t.replace(/\s/g, '').length >= 0.5) return true
  return false
}

/** Heuristic: short lines that look like resume section titles. */
export function isResumeSectionHeading(line: string): boolean {
  const t = line.trim()
  if (t.length < 3) return false
  if (SECTION_HEADING_RE.test(t)) return true
  if (t.length > 40) return false
  if (looksLikeEmailOrPhone(t)) return false
  if (t === t.toUpperCase() && /[A-Z]/.test(t)) {
    const letters = [...t].filter((ch) => /\p{L}/u.test(ch)).length
    return letters >= 3
  }
  return false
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

function classifySourceLines(lines: string[]): { text: string; kind: LineKind }[] {
  const firstNonEmpty = lines.findIndex((l) => l.trim())
  let beforeFirstSection = true

  return lines.map((text, index) => {
    const trimmed = text.trim()
    if (!trimmed) return { text, kind: 'blank' as const }
    if (index === firstNonEmpty) return { text, kind: 'name' as const }
    if (isResumeSectionHeading(trimmed)) {
      beforeFirstSection = false
      return { text, kind: 'section' as const }
    }
    if (beforeFirstSection) return { text, kind: 'header' as const }
    return { text, kind: 'body' as const }
  })
}

function isEndOfClassicHeaderBlock(
  classified: { text: string; kind: LineKind }[],
  index: number,
): boolean {
  const kind = classified[index].kind
  if (kind !== 'name' && kind !== 'header') return false
  for (let j = index + 1; j < classified.length; j += 1) {
    const next = classified[j].kind
    if (next === 'blank') continue
    return next === 'section' || next === 'body'
  }
  return true
}


function displayTextForLine(text: string, kind: LineKind, template: ResumePdfTemplate): string {
  if (kind === 'section' && template === 'classic') return text.trim().toUpperCase()
  return text
}

function drawHorizontalRule(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  thickness: number,
  color: RGB,
) {
  page.drawLine({
    start: { x, y },
    end: { x: x + width, y },
    thickness,
    color,
  })
}

function addTextEntries(
  flow: FlowEntry[],
  parts: string[],
  font: PDFFont,
  kind: LineKind,
  template: ResumePdfTemplate,
  style: (typeof TEMPLATE_STYLE)[ResumePdfTemplate],
  maxWidth: number,
) {
  const fontSize =
    kind === 'name'
      ? style.nameSize
      : kind === 'section'
        ? template === 'compact'
          ? style.sectionSize + 0.5
          : style.sectionSize
        : style.fontSize
  const lineHeight =
    kind === 'name'
      ? style.lineHeight + 2
      : kind === 'section'
        ? template === 'compact'
          ? style.lineHeight
          : style.lineHeight + 2
        : style.lineHeight
  const align: 'left' | 'center' =
    template === 'classic' && (kind === 'name' || kind === 'header') ? 'center' : 'left'
  const textColor = BODY_COLOR
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]
    const isFirstPart = i === 0
    flow.push({
      height: lineHeight,
      draw(page, baselineY) {
        if (!part) return
        const textWidth = font.widthOfTextAtSize(part, fontSize)
        const x =
          align === 'center' ? style.marginX + (maxWidth - textWidth) / 2 : style.marginX

        page.drawText(part, {
          x,
          y: baselineY,
          size: fontSize,
          font,
          color: textColor,
        })

        if (kind === 'section' && isFirstPart && part.trim()) {
          const ruleY = baselineY - 3
          const tw = font.widthOfTextAtSize(part, fontSize)
          if (template === 'classic') {
            const ruleW = Math.min(Math.max(tw + 12, 48), maxWidth * 0.45)
            drawHorizontalRule(page, style.marginX, ruleY, ruleW, 0.75, RULE_GRAY)
          } else if (template === 'compact') {
            page.drawRectangle({
              x: style.marginX - 7,
              y: baselineY - 2,
              width: 2,
              height: fontSize + 2,
              color: RULE_GRAY,
            })
            const trailX = x + tw + 8
            const trailW = Math.min(maxWidth - (trailX - style.marginX), 72)
            if (trailW > 16) {
              drawHorizontalRule(page, trailX, ruleY, trailW, 0.5, RULE_GRAY)
            }
          } else if (template === 'modern') {
            const ruleW = Math.min(Math.max(tw + 16, 56), maxWidth)
            drawHorizontalRule(page, style.marginX, ruleY, ruleW, 0.6, ACCENT_TEAL)
          }
        }
      },
    })
  }
}

function addHeaderDividerRule(
  flow: FlowEntry[],
  template: ResumePdfTemplate,
  style: (typeof TEMPLATE_STYLE)[ResumePdfTemplate],
  maxWidth: number,
) {
  const gap = template === 'compact' ? 4 : 6
  const thickness = template === 'modern' ? 1.1 : 0.65
  const color = template === 'modern' ? ACCENT_TEAL : RULE_GRAY
  const extra = template === 'classic' ? 4 : 2
  flow.push({
    height: gap + thickness + gap + extra,
    draw(page, baselineY) {
      drawHorizontalRule(page, style.marginX, baselineY - gap, maxWidth, thickness, color)
    },
  })
}

function buildTemplateFlow(
  classified: { text: string; kind: LineKind }[],
  fonts: PDFFont[],
  template: ResumePdfTemplate,
  style: (typeof TEMPLATE_STYLE)[ResumePdfTemplate],
  maxWidth: number,
): FlowEntry[] {
  const flow: FlowEntry[] = []

  classified.forEach((row, index) => {
    const display = displayTextForLine(row.text, row.kind, template)
    const font = pickFont(fonts, display)

    if (row.kind === 'blank') {
      flow.push({
        height: style.lineHeight * 0.55,
        draw() {},
      })
      return
    }

    if (row.kind === 'section' && flow.length > 0) {
      flow.push({ height: template === 'compact' ? 3 : 6, draw() {} })
    }

    const fontSize =
      row.kind === 'name'
        ? style.nameSize
        : row.kind === 'section'
          ? template === 'compact'
            ? style.sectionSize + 0.5
            : style.sectionSize
          : style.fontSize
    const parts = wrapLine(display, font, fontSize, maxWidth)
    addTextEntries(flow, parts, font, row.kind, template, style, maxWidth)

    if (template === 'modern' && row.kind === 'name') {
      addHeaderDividerRule(flow, template, style, maxWidth)
    } else if (template === 'classic' && isEndOfClassicHeaderBlock(classified, index)) {
      addHeaderDividerRule(flow, template, style, maxWidth)
    } else if (template === 'compact' && row.kind === 'name') {
      flow.push({ height: 4, draw() {} })
    }
  })

  if (flow.length === 0) {
    flow.push({
      height: style.lineHeight,
      draw(page, baselineY) {
        page.drawText('', {
          x: style.marginX,
          y: baselineY,
          size: style.fontSize,
          font: fonts[0],
          color: BODY_COLOR,
        })
      },
    })
  }

  return flow
}

function paginateFlow(flow: FlowEntry[], usableHeight: number): FlowEntry[][] {
  const pages: FlowEntry[][] = []
  let current: FlowEntry[] = []
  let used = 0

  for (const entry of flow) {
    if (used + entry.height > usableHeight && current.length > 0) {
      pages.push(current)
      current = []
      used = 0
    }
    current.push(entry)
    used += entry.height
  }
  if (current.length) pages.push(current)
  return pages.length ? pages : [[]]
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
  const classified = classifySourceLines(sourceLines)
  const flow = buildTemplateFlow(classified, fonts, template, style, maxWidth)
  const usableHeight = PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM
  const pageFlows = paginateFlow(flow, usableHeight)

  for (const pageFlow of pageFlows) {
    const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    let y = PAGE_HEIGHT - MARGIN_TOP - style.fontSize
    for (const entry of pageFlow) {
      entry.draw(page, y)
      y -= entry.height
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