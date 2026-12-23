import { NextResponse } from 'next/server'
import {
  geoHeadersFromRequest,
  resolveSearchLocation,
} from '@/lib/jobs/location-context'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const userLocation = (searchParams.get('location') || '').trim()
  const resolved = await resolveSearchLocation({
    userLocation: userLocation || undefined,
    geo: geoHeadersFromRequest(request),
  })
  return NextResponse.json({ location: resolved })
}

export async function POST(request: Request) {
  let body: { location?: string } = {}
  try {
    body = (await request.json()) as { location?: string }
  } catch {
    body = {}
  }
  const resolved = await resolveSearchLocation({
    userLocation: (body.location || '').trim() || undefined,
    geo: geoHeadersFromRequest(request),
  })
  return NextResponse.json({ location: resolved })
}
