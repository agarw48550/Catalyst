import { NextResponse } from 'next/server'
import { suggestLocations } from '@/lib/jobs/location-context'
import { clientIpFromRequest } from '@/lib/security/request-ip'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { apiErrorBody } from '@/lib/api/error-codes'

export const runtime = 'nodejs'

const LOCATION_IP_LIMIT = 40

export async function GET(request: Request) {
  const ip = clientIpFromRequest(request)
  const limited = await enforceRateLimit({
    key: `jobs:location:ip:${ip}`,
    limit: LOCATION_IP_LIMIT,
    windowMs: 60_000,
  })
  if (!limited.allowed) {
    return NextResponse.json(
      { suggestions: [], error: 'rate_limited' },
      { status: 429, headers: rateLimitHeaders(limited, LOCATION_IP_LIMIT) },
    )
  }
  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim()
  const countryHintRaw = (searchParams.get('country') || '').trim().toUpperCase()
  const countryHint =
    countryHintRaw === 'IN' || countryHintRaw === 'SG' || countryHintRaw === 'OTHER'
      ? countryHintRaw
      : undefined
  if (q.length > 200) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Query must be 200 characters or fewer.'),
      { status: 400 },
    )
  }
  if (q.length < 2) {
    return NextResponse.json({ suggestions: [] })
  }
  const suggestions = await suggestLocations(q, { limit: 6, countryHint })
  return NextResponse.json({ suggestions })
}
