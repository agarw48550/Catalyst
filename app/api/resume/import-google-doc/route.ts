import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import {
  googleDocExportUrl,
  importGoogleDocByLink,
} from '@/lib/resume/google-docs'
import { RESUME_INPUT_MAX_CHARS } from '@/lib/validations'

const bodySchema = z.object({
  url: z.string().min(8).max(2000),
})

export async function POST(request: Request) {
  try {
    const { requireClerkUserId } = await import('@/lib/supabase-clerk')
    await requireClerkUserId()
    const raw = await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_GOOGLE_DOC_URL', 'Paste a Google Docs link.'),
        { status: 400 },
      )
    }

    const result = await importGoogleDocByLink(parsed.data.url)
    if (!result.ok) {
      const status =
        result.code === 'INVALID_GOOGLE_DOC_URL'
          ? 400
          : result.code === 'GOOGLE_DOC_NOT_SHARED'
            ? 403
            : 422
      return NextResponse.json(apiErrorBody(result.code, result.message), { status })
    }

    const text = result.text.slice(0, RESUME_INPUT_MAX_CHARS)
    return NextResponse.json({
      text,
      docId: result.docId,
      source: result.source,
      // Public export URL — works only while the doc stays “anyone with the link”.
      pdfExportUrl: googleDocExportUrl(result.docId, 'pdf'),
      txtExportUrl: googleDocExportUrl(result.docId, 'txt'),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to import Google Doc'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'GOOGLE_DOC_IMPORT_FAILED', message),
      { status }
    )
  }
}
