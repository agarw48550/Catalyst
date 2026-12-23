import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { extractCanvaDesignId } from '@/lib/resume/canva'
import {
  canvaOAuthConfigured,
  isCanvaWritebackEnabled,
} from '@/lib/resume/phase2'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  url: z.string().trim().min(8).max(500),
  text: z.string().trim().min(1).max(100_000),
  confirm: z.literal(true),
})

/**
 * Canva write-back / autofill — behind NEXT_PUBLIC_RESUME_CANVA_WRITEBACK_ENABLED.
 * Needs Enterprise brand templates for reliable autofill; see setup doc.
 */
export async function POST(request: Request) {
  try {
    await requireClerkUserId()

    if (!isCanvaWritebackEnabled()) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          'Canva write-back is off. Enable NEXT_PUBLIC_RESUME_CANVA_WRITEBACK_ENABLED after Canva Connect OAuth is ready.'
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

    const designId = extractCanvaDesignId(parsed.data.url)
    if (!designId) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Paste a Canva design link to write back to.'),
        { status: 400 }
      )
    }

    if (!canvaOAuthConfigured()) {
      return NextResponse.json(
        {
          errorCode: 'CANVA_OAUTH_NOT_CONFIGURED',
          error:
            'Canva write-back flag is on, but CANVA_CLIENT_ID / CANVA_CLIENT_SECRET / CANVA_REDIRECT_URI are not set.',
          setupDoc: '/docs/resume-import-phase-2.md',
          designId,
        },
        { status: 501 }
      )
    }

    return NextResponse.json(
      {
        errorCode: 'CANVA_WRITEBACK_PENDING',
        error:
          'Canva OAuth keys are present, but Connect write-back / autofill is not wired yet. Download PDF/DOCX meanwhile.',
        setupDoc: '/docs/resume-import-phase-2.md',
        designId,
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
