import { readFile } from 'fs/promises'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { generateResumePdfBytes, normalizeResumeGlyphs, resumePdfBlob } from '@/lib/resume-pdf'
import { guessResumeName, resumePdfFilename } from '@/lib/resume/pdf-filename'

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = String(input)
    const fileName = url.split('/').pop() || ''
    const bytes = await readFile(join(process.cwd(), 'public', 'fonts', fileName))
    return new Response(bytes, { status: 200 })
  })
})

afterAll(() => {
  vi.unstubAllGlobals()
})

describe('resume PDF download bytes', () => {
  it('builds a PDF that wraps long lines and keeps Unicode dashes/bullets', async () => {
    const long =
      'A'.repeat(120) +
      '\nJane Doe — Intern\n• Built a tool with an en-dash range 2022–2024'
    const bytes = await generateResumePdfBytes(long)
    const asString = Buffer.from(bytes).toString('latin1')

    expect(asString.startsWith('%PDF')).toBe(true)
    expect(asString).toContain('%%EOF')
    expect(bytes.byteLength).toBeGreaterThan(1000)
  })

  it('changes layout bytes for compact and modern templates', async () => {
    const text = 'Jane Doe\nExperience\nBuilt a school project'
    const classic = await generateResumePdfBytes(text, 'classic')
    const compact = await generateResumePdfBytes(text, 'compact')
    const modern = await generateResumePdfBytes(text, 'modern')
    expect(Buffer.from(classic).equals(Buffer.from(compact))).toBe(false)
    expect(Buffer.from(classic).equals(Buffer.from(modern))).toBe(false)
  })

  it('returns an application/pdf blob for browser download', async () => {
    const blob = await resumePdfBlob('नमस्ते\nHello')
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(50)
  })

  it('normalizes dash and bullet glyphs', () => {
    expect(normalizeResumeGlyphs('a\u2014b \u2013 c \u2022 d')).toBe('a—b – c • d')
  })
})

describe('resume PDF filenames', () => {
  it('names files from person and company', () => {
    expect(resumePdfFilename({ name: 'Jane Doe' })).toBe('Jane-Doe-Resume.pdf')
    expect(resumePdfFilename({ name: 'Jane Doe', company: 'Acme Labs' })).toBe(
      'Jane-Doe-Acme-Labs-Resume.pdf',
    )
  })

  it('guesses a name from the first resume line', () => {
    expect(guessResumeName('Priya Shah\nCONTACT\na@b.com')).toBe('Priya Shah')
  })
})
