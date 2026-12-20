/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockImportGoogleDocByLink } = vi.hoisted(() => ({
  mockImportGoogleDocByLink: vi.fn(),
}))

vi.mock('@/lib/resume/google-docs', async () => {
  const actual = await vi.importActual<typeof import('@/lib/resume/google-docs')>(
    '@/lib/resume/google-docs'
  )
  return {
    ...actual,
    importGoogleDocByLink: mockImportGoogleDocByLink,
  }
})

vi.mock('@/lib/supabase-clerk', () => ({
  requireClerkUserId: vi.fn().mockResolvedValue('user_test'),
  createSupabaseServerClient: vi.fn(),
}))

import { POST } from '../import-google-doc/route'

describe('POST /api/resume/import-google-doc', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns extracted text and pdf export url for a shared doc', async () => {
    mockImportGoogleDocByLink.mockResolvedValue({
      ok: true,
      text: 'Resume body',
      docId: '1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y',
      source: 'txt',
    })

    const response = await POST(
      new Request('http://localhost/api/resume/import-google-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://docs.google.com/document/d/1REOsETl4MdbwTco7LihNhPf6H2OOubLRThxERZhi_0Y/edit',
        }),
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(200)
    expect(payload.text).toBe('Resume body')
    expect(payload.pdfExportUrl).toContain('/export?format=pdf')
  })

  it('returns 403 when the doc is not shared', async () => {
    mockImportGoogleDocByLink.mockResolvedValue({
      ok: false,
      code: 'GOOGLE_DOC_NOT_SHARED',
      message: 'not shared',
    })

    const response = await POST(
      new Request('http://localhost/api/resume/import-google-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://docs.google.com/document/d/privateDocId123456789012345/edit',
        }),
      })
    )
    const payload = await response.json()
    expect(response.status).toBe(403)
    expect(payload.errorCode).toBe('GOOGLE_DOC_NOT_SHARED')
  })
})
