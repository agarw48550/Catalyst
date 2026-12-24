import { NextResponse } from 'next/server'
import {
  geoHeadersFromRequest,
  resolveSearchLocation,
} from '@/lib/jobs/location-context'
import { clientIpFromRequest } from '@/lib/security/request-ip'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'
import { apiErrorBody } from '@/lib/api/error-codes'

export const runtime = 'nodejs'

const LOCATION_IP_LIMIT = 40
const MAX_LOCATION_CHARS = 200

async function guard(request: Request) {
  const ip = clientIpFromRequest(request)
  return enforceRateLimit({
    key: `jobs:location:ip:${ip}`,
    limit: LOCATION_IP_LIMIT,
    windowMs: 60_000,
  })
}

function clampLocation(value: string | undefined | null): string | undefined {
  const trimmed = (value || '').trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, MAX_LOCATION_CHARS)
}

export async function GET(request: Request) {
  const limited = await guard(request)
  if (!limited.allowed) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Too many location lookups. Please wait a minute.'),
      { status: 429, headers: rateLimitHeaders(limited, LOCATION_IP_LIMIT) },
    )
  }
  const { searchParams } = new URL(request.url)
  const raw = (searchParams.get('location') || '').trim()
  if (raw.length > MAX_LOCATION_CHARS) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Location must be 200 characters or fewer.'),
      { status: 400 },
    )
  }
  const resolved = await resolveSearchLocation({
    userLocation: clampLocation(raw),
    geo: geoHeadersFromRequest(request),
  })
  return NextResponse.json({ location: resolved })
}

export async function POST(request: Request) {
  const limited = await guard(request)
  if (!limited.allowed) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Too many location lookups. Please wait a minute.'),
      { status: 429, headers: rateLimitHeaders(limited, LOCATION_IP_LIMIT) },
    )
  }
  let body: { location?: string } = {}
  try {
    body = (await request.json()) as { location?: string }
  } catch {
    body = {}
  }
  const raw = typeof body.location === 'string' ? body.location.trim() : ''
  if (raw.length > MAX_LOCATION_CHARS) {
    return NextResponse.json(
      apiErrorBody('INVALID_INPUT', 'Location must be 200 characters or fewer.'),
      { status: 400 },
    )
  }
  const resolved = await resolveSearchLocation({
    userLocation: clampLocation(raw),
    geo: geoHeadersFromRequest(request),
  })
  return NextResponse.json({ location: resolved })
}
