import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { extractGoogleDocId } from '@/lib/resume/google-doc-id'
import {
  googleDocsOAuthConfigured,
  isDocsWritebackEnabled,
} from '@/lib/resume/phase2'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  url: z.string().trim().min(8).max(500),
  text: z.string().trim().min(1).max(100_000),
  confirm: z.literal(true),
})

/**
 * Write tailored resume text back to Google Docs.
 * Behind NEXT_PUBLIC_RESUME_DOCS_WRITEBACK_ENABLED + OAuth keys.
 */
export async function POST(request: Request) {
  try {
    await requireClerkUserId()

    if (!isDocsWritebackEnabled()) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          'Google Docs write-back is off. Enable NEXT_PUBLIC_RESUME_DOCS_WRITEBACK_ENABLED after OAuth is ready.'
        ),
        { status: 403 }
      )
    }

    const raw = await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid input'),
        { status: 400 }
      )
    }

    const docId = extractGoogleDocId(parsed.data.url)
    if (!docId) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Paste a Google Docs link to write back to.'),
        { status: 400 }
      )
    }

    if (!googleDocsOAuthConfigured()) {
      return NextResponse.json(
        {
          errorCode: 'DOCS_OAUTH_NOT_CONFIGURED',
          error:
            'Docs write-back flag is on, but GOOGLE_DOCS_CLIENT_ID / GOOGLE_DOCS_CLIENT_SECRET / GOOGLE_DOCS_REDIRECT_URI are not set.',
          setupDoc: '/docs/resume-import-phase-2.md',
          docId,
        },
        { status: 501 }
      )
    }

    // Token exchange + documents.batchUpdate intentionally deferred until Ayaan
    // adds OAuth clients. See docs/resume-import-phase-2.md.
    return NextResponse.json(
      {
        errorCode: 'DOCS_WRITEBACK_PENDING',
        error:
          'Google Docs OAuth keys are present, but the write-back token flow is not wired yet.',
        setupDoc: '/docs/resume-import-phase-2.md',
        docId,
      },
      { status: 501 }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Write-back failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', message),
      { status }
    )
  }
}
