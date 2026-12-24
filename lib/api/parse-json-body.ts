import { NextResponse } from 'next/server'
import { apiErrorBody } from '@/lib/api/error-codes'

export type ParseJsonOk = { ok: true; value: unknown }
export type ParseJsonErr = { ok: false; response: NextResponse }
export type ParseJsonResult = ParseJsonOk | ParseJsonErr

/** Parse a request body as JSON; malformed bodies become a 400 response. */
export async function parseJsonBody(request: Request): Promise<ParseJsonResult> {
  try {
    return { ok: true, value: await request.json() }
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Invalid JSON body.'),
        { status: 400 },
      ),
    }
  }
}
