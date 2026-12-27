/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockGenerateGeminiOnlyWithContents,
  mockExtractText,
  mockGetDocumentProxy,
  mockRequireClerkUserId,
  mockGetMineruConfig,
  mockExtractResumeWithMineru,
  mockCreatePdfParseJob,
  mockProcessPdfParseJob,
} = vi.hoisted(() => ({
  mockGenerateGeminiOnlyWithContents: vi.fn(),
  mockExtractText: vi.fn(),
  mockGetDocumentProxy: vi.fn(),
  mockRequireClerkUserId: vi.fn(),
  mockGetMineruConfig: vi.fn(),
  mockExtractResumeWithMineru: vi.fn(),
  mockCreatePdfParseJob: vi.fn(),
  mockProcessPdfParseJob: vi.fn(),
}))

vi.mock('@/lib/ai/gemini', () => ({
  generateGeminiOnlyWithContents: mockGenerateGeminiOnlyWithContents,
  RESUME_MODEL_CANDIDATES: ['gemma-4-31b-it', 'gemma-4-26b-a4b-it'],
}))

vi.mock('unpdf', () => ({
  extractText: mockExtractText,
  getDocumentProxy: mockGetDocumentProxy,
}))

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: mockRequireClerkUserId,
}))

vi.mock('@/lib/security/rate-limit', () => ({
  enforceRateLimit: vi.fn(async () => ({ allowed: true, remaining: 9, resetAt: Date.now() + 60_000 })),
  rateLimitHeaders: () => ({}),
}))

vi.mock('@/lib/resume/mineru', () => ({
  getMineruConfig: mockGetMineruConfig,
  extractResumeWithMineru: mockExtractResumeWithMineru,
}))

vi.mock('@/lib/resume/mineru-jobs', () => ({
  createPdfParseJob: mockCreatePdfParseJob,
  processPdfParseJob: mockProcessPdfParseJob,
}))

vi.mock('next/server', async () => {
  const actual = await vi.importActual<typeof import('next/server')>('next/server')
  return {
    ...actual,
    after: (fn: () => void) => {
      void fn()
    },
  }
})

import { POST } from '../parse-pdf/route'

/** Minimal bytes that pass the `%PDF-` magic-byte gate. */
function pdfFile(contents = 'pdf-bytes', name = 'resume.pdf') {
  return new File([`%PDF-1.4\n${contents}`], name, { type: 'application/pdf' })
}

function makeRequest(file?: File) {
  const formData = new FormData()
  if (file) {
    formData.append('file', file)
  }

  return new Request('http://localhost/api/resume/parse-pdf', {
    method: 'POST',
    body: formData,
  })
}

describe('POST /api/resume/parse-pdf', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireClerkUserId.mockResolvedValue('user_test')
    mockGetDocumentProxy.mockResolvedValue({})
    mockGetMineruConfig.mockReturnValue({ enabled: false, timeoutMs: 90_000 })
    mockCreatePdfParseJob.mockResolvedValue({ unavailable: true })
    mockProcessPdfParseJob.mockResolvedValue(undefined)
  })

  it('returns 400 when no file is uploaded', async () => {
    const response = await POST(makeRequest())

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'NO_FILE',
      error: 'No file uploaded',
    })
  })

  it('extracts text from a Word .docx resume', async () => {
    const bytes = Buffer.from(
      'UEsDBBQAAAAAAFcPmF0S/wjaoQEAAKEBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbDw/eG1sIHZlcnNpb249IjEuMCIgZW5jb2Rpbmc9IlVURi04Ij8+CjxUeXBlcyB4bWxucz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL3BhY2thZ2UvMjAwNi9jb250ZW50LXR5cGVzIj4KPERlZmF1bHQgRXh0ZW5zaW9uPSJyZWxzIiBDb250ZW50VHlwZT0iYXBwbGljYXRpb24vdm5kLm9wZW54bWxmb3JtYXRzLXBhY2thZ2UucmVsYXRpb25zaGlwcyt4bWwiLz4KPERlZmF1bHQgRXh0ZW5zaW9uPSJ4bWwiIENvbnRlbnRUeXBlPSJhcHBsaWNhdGlvbi94bWwiLz4KPE92ZXJyaWRlIFBhcnROYW1lPSIvd29yZC9kb2N1bWVudC54bWwiIENvbnRlbnRUeXBlPSJhcHBsaWNhdGlvbi92bmQub3BlbnhtbGZvcm1hdHMtb2ZmaWNlZG9jdW1lbnQud29yZHByb2Nlc3NpbmdtbC5kb2N1bWVudC5tYWluK3htbCIvPgo8L1R5cGVzPlBLAwQUAAAAAABXD5hdhW1gphsBAAAbAQAACwAAAF9yZWxzLy5yZWxzPD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPFJlbGF0aW9uc2hpcHMgeG1sbnM9Imh0dHA6Ly9zY2hlbWFzLm9wZW54bWxmb3JtYXRzLm9yZy9wYWNrYWdlLzIwMDYvcmVsYXRpb25zaGlwcyI+CjxSZWxhdGlvbnNoaXAgSWQ9InJJZDEiIFR5cGU9Imh0dHA6Ly9zY2hlbWFzLm9wZW54bWxmb3JtYXRzLm9yZy9vZmZpY2VEb2N1bWVudC8yMDA2L3JlbGF0aW9uc2hpcHMvb2ZmaWNlRG9jdW1lbnQiIFRhcmdldD0id29yZC9kb2N1bWVudC54bWwiLz4KPC9SZWxhdGlvbnNoaXBzPlBLAwQUAAAAAABXD5hd0QVVuvIAAADyAAAAEQAAAHdvcmQvZG9jdW1lbnQueG1sPD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHc6ZG9jdW1lbnQgeG1sbnM6dz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL3dvcmRwcm9jZXNzaW5nbWwvMjAwNi9tYWluIj4KPHc6Ym9keT48dzpwPjx3OnI+PHc6dD5Qcml5YSBTaGFoIHJlc3VtZSBleHBlcmllbmNlIGVkdWNhdGlvbiBza2lsbHMgVHlwZVNjcmlwdDwvdzp0PjwvdzpyPjwvdzpwPjwvdzpib2R5Pjwvdzpkb2N1bWVudD5QSwECFAMUAAAAAABXD5hdEv8I2qEBAAChAQAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAAAFcPmF2FbWCmGwEAABsBAAALAAAAAAAAAAAAAACAAdIBAABfcmVscy8ucmVsc1BLAQIUAxQAAAAAAFcPmF3RBVW68gAAAPIAAAARAAAAAAAAAAAAAACAARYDAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAwADALkAAAA3BAAAAAA=',
      'base64',
    )
    const file = new File([bytes], 'resume.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    const response = await POST(makeRequest(file))
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.text).toMatch(/Priya Shah/)
    expect(response.headers.get('X-Extraction-Method')).toBe('docx')
  })

  it('returns 400 when a non-PDF file is uploaded', async () => {
    const file = new File(['hello'], 'resume.txt', { type: 'text/plain' })

    const response = await POST(makeRequest(file))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'NOT_PDF',
      error: 'Upload a PDF or Word .docx resume.',
    })
  })

  it('returns 400 when the PDF is larger than 5MB', async () => {
    const largeFile = {
      type: 'application/pdf',
      size: 5 * 1024 * 1024 + 1,
    } as File

    const response = await POST({
      formData: async () => ({
        get: () => largeFile,
      }),
    } as unknown as Request)

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'FILE_TOO_LARGE',
      error: 'File must be under 5MB',
    })
  })

  it('extracts text locally via unpdf without calling the vision model', async () => {
    const extracted = ['  Jane Doe\nSoftware Engineer\nEXPERIENCE\nIntern at Acme\nSKILLS\nPython, SQL  ']
    mockExtractText.mockResolvedValue({ totalPages: 1, text: extracted })

    const file = pdfFile()
    const response = await POST(makeRequest(file))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.text).toContain('Jane Doe\nSoftware Engineer')
    expect(payload.pageCount).toBe(1)
    expect(response.headers.get('X-Extraction-Method')).toBe('local')
    expect(mockExtractText).toHaveBeenCalledWith(expect.anything(), { mergePages: false })
    expect(mockGenerateGeminiOnlyWithContents).not.toHaveBeenCalled()
  })

  it('preserves line breaks across pages instead of collapsing whitespace', async () => {
    mockExtractText.mockResolvedValue({
      totalPages: 2,
      text: ['Jane Doe\nEXPERIENCE\n- Intern at Acme', 'EDUCATION\n- Secondary 4'],
    })

    const file = pdfFile()
    const response = await POST(makeRequest(file))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.text).toBe('Jane Doe\nEXPERIENCE\n- Intern at Acme\n\nEDUCATION\n- Secondary 4')
    expect(payload.text.includes('\n')).toBe(true)
    expect(payload.text).not.toMatch(/Jane Doe EXPERIENCE/)
  })

  it('falls back to the vision model when local extraction yields little/no text (scanned PDF)', async () => {
    mockExtractText.mockResolvedValue({ totalPages: 1, text: '  ' })
    mockGenerateGeminiOnlyWithContents.mockResolvedValue({
      text: 'Jane Doe\nSoftware Engineer',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const file = pdfFile()
    const response = await POST(makeRequest(file))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.text).toBe('Jane Doe\nSoftware Engineer')
    expect(payload.pageCount).toBe(1)
    expect(payload.structured?.contact?.fullName).toBe('Jane Doe')
    expect(response.headers.get('X-Extraction-Method')).toBe('vision-model')
    expect(mockGenerateGeminiOnlyWithContents).toHaveBeenCalledTimes(1)
  })

  it('strips a leaked preamble line from the vision-model fallback response', async () => {
    mockExtractText.mockResolvedValue({ totalPages: 1, text: '' })
    mockGenerateGeminiOnlyWithContents.mockResolvedValue({
      text: 'Here is the extracted text:\nJane Doe\nSoftware Engineer',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const file = pdfFile()
    const response = await POST(makeRequest(file))
    const payload = await response.json()

    expect(payload.text).toBe('Jane Doe\nSoftware Engineer')
  })

  it('falls back to the vision model when local extraction throws', async () => {
    mockExtractText.mockRejectedValue(new Error('bad pdf structure'))
    mockGenerateGeminiOnlyWithContents.mockResolvedValue({
      text: 'Jane Doe\nSoftware Engineer',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const file = pdfFile()
    const response = await POST(makeRequest(file))

    expect(response.status).toBe(200)
    expect(mockGenerateGeminiOnlyWithContents).toHaveBeenCalledTimes(1)
  })

  it('returns 422 when neither local extraction nor the vision model find text', async () => {
    mockExtractText.mockResolvedValue({ totalPages: 1, text: '' })
    mockGenerateGeminiOnlyWithContents.mockResolvedValue({
      text: '   ',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const file = pdfFile()
    const response = await POST(makeRequest(file))

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toEqual({
      errorCode: 'PDF_EXTRACT_FAILED',
      error: 'Could not extract text from this PDF. Try a text PDF or a Word .docx file.',
    })
  })

  it('returns 422 when the vision model fallback fails', async () => {
    mockExtractText.mockResolvedValue({ totalPages: 1, text: '' })
    mockGenerateGeminiOnlyWithContents.mockRejectedValue(new Error('Gemma PDF extraction failed'))

    const file = pdfFile()
    const response = await POST(makeRequest(file))

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toMatchObject({
      errorCode: 'PDF_EXTRACT_FAILED',
    })
  })

  it('returns a clean local parse immediately and does not start MinerU', async () => {
    mockGetMineruConfig.mockReturnValue({ enabled: true, timeoutMs: 90_000 })
    mockExtractText.mockResolvedValue({
      totalPages: 1,
      text: ['Jane Doe\nEXPERIENCE\nIntern at Acme\nSKILLS\nPython, SQL'],
    })

    const response = await POST(makeRequest(pdfFile()))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.extractionMethod).toBe('local')
    expect(payload.mineruJobId).toBeNull()
    expect(mockCreatePdfParseJob).not.toHaveBeenCalled()
    expect(mockExtractResumeWithMineru).not.toHaveBeenCalled()
  })

  it('returns mixed-column local text first and starts a background MinerU job', async () => {
    mockGetMineruConfig.mockReturnValue({ enabled: true, timeoutMs: 90_000 })
    mockCreatePdfParseJob.mockResolvedValue({
      job: { id: '11111111-1111-1111-1111-111111111111' },
    })
    mockExtractText.mockResolvedValue({
      totalPages: 1,
      text: ['CONTACT Priya Shah\nemail Student builder\n+91 98765 43210 EXPERIENCE\nNew Delhi Intern'],
    })

    const response = await POST(makeRequest(pdfFile()))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.text).toContain('CONTACT Priya Shah')
    expect(payload.extractionMethod).toBe('local')
    expect(payload.mineruJobId).toBe('11111111-1111-1111-1111-111111111111')
    expect(mockCreatePdfParseJob).toHaveBeenCalled()
    expect(mockExtractResumeWithMineru).not.toHaveBeenCalled()
  })

  it('keeps a full PDF copy for MinerU after the local parser consumes its buffer', async () => {
    mockGetMineruConfig.mockReturnValue({ enabled: true, timeoutMs: 90_000 })
    mockCreatePdfParseJob.mockResolvedValue({
      job: { id: '11111111-1111-1111-1111-111111111111' },
    })
    mockGetDocumentProxy.mockImplementation(async (bytes: Uint8Array) => {
      bytes.fill(0)
      return {}
    })
    mockExtractText.mockResolvedValue({ totalPages: 1, text: [''] })

    const file = pdfFile('scanned-image-bytes-that-must-survive-local-parse')
    const response = await POST(makeRequest(file))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.mineruJobId).toBe('11111111-1111-1111-1111-111111111111')
    const stored = mockCreatePdfParseJob.mock.calls[0]?.[0]?.input?.pdfBase64 as string
    const decoded = Buffer.from(stored, 'base64')
    expect(decoded.byteLength).toBeGreaterThan(30)
    expect(decoded.subarray(0, 5).toString()).toBe('%PDF-')
  })

  it('strips leaked vision reasoning from a scanned PDF fallback', async () => {
    mockExtractText.mockResolvedValue({ totalPages: 1, text: '' })
    mockGenerateGeminiOnlyWithContents.mockResolvedValue({
      text: '* Input: An image of a resume\n* The resume contains contact details\nJane Doe\nSoftware Engineer with campus project experience.',
      model: 'gemma-4-31b-it',
      fallbackUsed: false,
      keyUsed: 'primary',
    })

    const response = await POST(makeRequest(pdfFile()))
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.text.startsWith('Jane Doe')).toBe(true)
    expect(payload.text).not.toMatch(/Input:/)
  })

  it('rejects non-PDF magic bytes even when type says application/pdf', async () => {
    const file = new File(['not-a-pdf'], 'resume.pdf', { type: 'application/pdf' })
    const response = await POST(makeRequest(file))
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ errorCode: 'NOT_PDF' })
  })
})
