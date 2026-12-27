import { NextResponse } from 'next/server'
import { extractText, getDocumentProxy } from 'unpdf'
import mammoth from 'mammoth'
import { apiErrorBody } from '@/lib/api/error-codes'
import { generateGeminiOnlyWithContents, RESUME_MODEL_CANDIDATES } from '@/lib/ai/gemini'
import { joinPdfPageTexts } from '@/lib/resume/join-pdf-pages'
import { parseStructuredResume } from '@/lib/resume/parse-structured'
import { extractResumeWithMineru, getMineruConfig } from '@/lib/resume/mineru'
import { requireClerkUserId } from '@/lib/supabase-clerk'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { logAndRespond } from '@/lib/api/route-errors'

export const maxDuration = 60

const MIN_VIABLE_TEXT_LENGTH = 40
const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_PDF_PAGES = 20
const LOCAL_EXTRACT_TIMEOUT_MS = 15_000
const PARSE_LIMIT = 10
const PARSE_WINDOW_MS = 60 * 60 * 1000

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function isDocx(file: File): boolean {
  const name = file.name.toLowerCase()
  return (
    name.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
}

function looksLikePdf(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) // %PDF-
}

function stripLeakedPreamble(text: string): string {
  const lines = text.split('\n')
  const first = lines[0]?.trim().toLowerCase() ?? ''
  const looksLikePreamble =
    first.length > 0 &&
    first.length < 120 &&
    /^(here is|here's|sure|okay|extracted text|the extracted text|below is)/.test(first)
  return looksLikePreamble ? lines.slice(1).join('\n').trim() : text
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function extractViaLocalParser(arrayBuffer: ArrayBuffer): Promise<{ text: string; pageCount: number | null }> {
  const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer))
  const numPages =
    typeof (pdf as { numPages?: number }).numPages === 'number'
      ? (pdf as { numPages: number }).numPages
      : null
  if (numPages != null && numPages > MAX_PDF_PAGES) {
    throw new Error('PDF_TOO_MANY_PAGES')
  }
  const extracted = await extractText(pdf, { mergePages: false })
  const pageCount = typeof extracted.totalPages === 'number' ? extracted.totalPages : numPages
  if (pageCount != null && pageCount > MAX_PDF_PAGES) {
    throw new Error('PDF_TOO_MANY_PAGES')
  }
  const text = joinPdfPageTexts(extracted.text as string | string[])
  return { text, pageCount }
}

async function extractViaVisionModel(arrayBuffer: ArrayBuffer): Promise<string> {
  const base64 = Buffer.from(arrayBuffer).toString('base64')

  const result = await generateGeminiOnlyWithContents({
    modelCandidates: [...RESUME_MODEL_CANDIDATES],
    temperature: 0.1,
    maxTokens: 4096,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'application/pdf', data: base64 } },
          {
            text: 'Extract ALL text content from this resume PDF. Return ONLY the raw text content exactly as it appears, preserving the structure (headings, bullet points, sections). Do not add any commentary or formatting instructions.',
          },
        ],
      },
    ],
  })

  return stripLeakedPreamble((result.text || '').trim())
}

function successResponse(opts: {
  text: string
  pageCount: number | null
  method: string
  markdown?: string
}) {
  const trimmed = opts.text.trim()
  return NextResponse.json(
    {
      text: trimmed,
      markdown: opts.markdown || trimmed,
      pageCount: opts.pageCount,
      structured: parseStructuredResume(trimmed),
      extractionMethod: opts.method,
    },
    { headers: { 'X-Extraction-Method': opts.method } },
  )
}

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `resume:parse-pdf:${userId}`,
      limit: PARSE_LIMIT,
      windowMs: PARSE_WINDOW_MS,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many resume uploads. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, PARSE_LIMIT) },
      )
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const language = typeof formData.get('language') === 'string' ? String(formData.get('language')) : undefined

    if (!file) {
      return NextResponse.json(apiErrorBody('NO_FILE', 'No file uploaded'), { status: 400 })
    }

    if (!isPdf(file) && !isDocx(file)) {
      return NextResponse.json(
        apiErrorBody('NOT_PDF', 'Upload a PDF or Word .docx resume.'),
        { status: 400 },
      )
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(apiErrorBody('FILE_TOO_LARGE', 'File must be under 5MB'), { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()

    if (isDocx(file)) {
      const extracted = await mammoth.extractRawText({ buffer: Buffer.from(arrayBuffer) })
      const text = (extracted.value || '').trim()
      if (!text) {
        return NextResponse.json(
          apiErrorBody('PDF_EXTRACT_FAILED', 'Could not read text from that Word file.'),
          { status: 422 },
        )
      }
      return successResponse({ text, pageCount: null, method: 'docx' })
    }

    const bytes = new Uint8Array(arrayBuffer)
    if (!looksLikePdf(bytes)) {
      return NextResponse.json(
        apiErrorBody('NOT_PDF', 'That file does not look like a PDF.'),
        { status: 400 },
      )
    }

    let text = ''
    let markdown = ''
    let pageCount: number | null = null
    let method = 'local'

    const localPromise = withTimeout(
      extractViaLocalParser(arrayBuffer),
      LOCAL_EXTRACT_TIMEOUT_MS,
      'PDF_EXTRACT_TIMEOUT',
    ).then(
      (local) => ({ ok: true as const, local }),
      (error: unknown) => ({ ok: false as const, error }),
    )

    const mineru = getMineruConfig()
    if (mineru.enabled) {
      try {
        const extracted = await extractResumeWithMineru({
          bytes,
          fileName: file.name || 'resume.pdf',
          language,
        })
        if (extracted.text.trim().length >= MIN_VIABLE_TEXT_LENGTH) {
          text = extracted.text
          markdown = extracted.markdown
          pageCount = extracted.pageCount
          method = 'mineru'
          const localResult = await localPromise
          if (!localResult.ok && localResult.error instanceof Error && localResult.error.message === 'PDF_TOO_MANY_PAGES') {
            return NextResponse.json(
              apiErrorBody('INVALID_INPUT', `PDF resumes can have at most ${MAX_PDF_PAGES} pages.`),
              { status: 400 },
            )
          }
          if (localResult.ok && localResult.local.pageCount != null && localResult.local.pageCount > MAX_PDF_PAGES) {
            return NextResponse.json(
              apiErrorBody('INVALID_INPUT', `PDF resumes can have at most ${MAX_PDF_PAGES} pages.`),
              { status: 400 },
            )
          }
          if (pageCount == null && localResult.ok) pageCount = localResult.local.pageCount
        }
      } catch (mineruError) {
        console.warn(
          'MinerU resume parse failed, falling back to the local parser',
          mineruError instanceof Error ? mineruError.message : 'unknown error',
        )
      }
    }

    if (method !== 'mineru') {
      const localResult = await localPromise
      if (localResult.ok) {
        text = localResult.local.text
        pageCount = localResult.local.pageCount
        method = 'local'
      } else if (localResult.error instanceof Error && localResult.error.message === 'PDF_TOO_MANY_PAGES') {
        return NextResponse.json(
          apiErrorBody('INVALID_INPUT', `PDF resumes can have at most ${MAX_PDF_PAGES} pages.`),
          { status: 400 },
        )
      } else {
        console.warn('Local PDF text extraction failed, falling back to vision model')
      }

      if (pageCount != null && pageCount > MAX_PDF_PAGES) {
        return NextResponse.json(
          apiErrorBody('INVALID_INPUT', `PDF resumes can have at most ${MAX_PDF_PAGES} pages.`),
          { status: 400 },
        )
      }

      if (text.length < MIN_VIABLE_TEXT_LENGTH) {
        method = 'vision-model'
        try {
          text = await extractViaVisionModel(arrayBuffer)
        } catch {
          return NextResponse.json(
            apiErrorBody('PDF_EXTRACT_FAILED', 'Could not extract text from this PDF. Try a text PDF or a Word .docx file.'),
            { status: 422 },
          )
        }
      }
    }

    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        apiErrorBody('PDF_EXTRACT_FAILED', 'Could not extract text from PDF. The file may be empty or corrupted.'),
        { status: 422 },
      )
    }

    return successResponse({ text, pageCount, method, markdown: markdown || text })
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json(apiErrorBody('UNAUTHORIZED', 'Please sign in again.'), { status: 401 })
    }
    return logAndRespond(error, {
      code: 'PDF_PARSE_FAILED',
      fallback: 'Could not read that file. Upload a PDF or Word .docx resume.',
      status: 400,
    })
  }
}
