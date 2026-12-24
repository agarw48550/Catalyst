import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { prepareCanvaImport } from '@/lib/resume/canva'
import { canvaOAuthConfigured, isCanvaImportEnabled } from '@/lib/resume/phase2'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  url: z.string().trim().min(8).max(500),
})

/**
 * Canva design import — behind NEXT_PUBLIC_RESUME_CANVA_IMPORT_ENABLED.
 * Full fetch needs Canva Connect OAuth keys (see docs/resume-import-phase-2.md).
 */
export async function POST(request: Request) {
  try {
    await requireClerkUserId()

    const raw = await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', parsed.error.issues[0]?.message || 'Invalid Canva URL'),
        { status: 400 }
      )
    }

    const result = prepareCanvaImport(parsed.data.url, {
      enabled: isCanvaImportEnabled(),
      oauthConfigured: canvaOAuthConfigured(),
    })

    if (!result.ok) {
      const status =
        result.code === 'CANVA_IMPORT_DISABLED'
          ? 403
          : result.code === 'INVALID_CANVA_URL'
            ? 400
            : 501
      return NextResponse.json(
        {
          errorCode: result.code,
          error: result.message,
          setupDoc: '/docs/resume-import-phase-2.md',
        },
        { status }
      )
    }

    return NextResponse.json({ text: result.text, designId: result.designId })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Canva import failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(
      apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', message),
      { status }
    )
  }
}
