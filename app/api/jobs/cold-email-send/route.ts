import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorBody } from '@/lib/api/error-codes'
import { isGmailSendEnabled } from '@/lib/jobs/cold-email'
import { requireClerkUserId } from '@/lib/supabase-clerk'

const bodySchema = z.object({
  to: z.string().trim().email(),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8000),
  confirm: z.literal(true),
})

/**
 * Gmail send is behind NEXT_PUBLIC_GMAIL_SEND_ENABLED.
 * When off (default), clients must use Copy / Open in Gmail fallbacks.
 * When on, this route still returns NOT_CONFIGURED until Ayaan wires OAuth
 * (Clerk Google + gmail.send, or a dedicated Google OAuth client).
 */
export async function POST(request: Request) {
  try {
    await requireClerkUserId()

    if (!isGmailSendEnabled()) {
      return NextResponse.json(
        apiErrorBody(
          'INVALID_INPUT',
          'Gmail send is not enabled. Use Copy or Open in Gmail, or ask an admin to turn on NEXT_PUBLIC_GMAIL_SEND_ENABLED after OAuth is ready.'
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

    // OAuth / token exchange intentionally not implemented until Google Cloud
    // consent + Clerk scopes are configured. See docs/gmail-send-setup.md.
    return NextResponse.json(
      {
        errorCode: 'GMAIL_NOT_CONFIGURED',
        error: 'Gmail send flag is on, but OAuth credentials are not configured yet.',
        setupDoc: '/docs/gmail-send-setup.md',
      },
      { status: 501 }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Send failed'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json(apiErrorBody(status === 401 ? 'UNAUTHORIZED' : 'SAVE_FAILED', message), {
      status,
    })
  }
}
