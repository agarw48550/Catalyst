import { NextResponse } from 'next/server'
import { suggestLocations } from '@/lib/jobs/location-context'

export const runtime = 'nodejs'

const hits = new Map<string, { count: number; resetAt: number }>()

function rateLimited(key: string) {
  const now = Date.now()
  const current = hits.get(key)
  if (!current || current.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + 60_000 })
    return false
  }
  current.count += 1
  return current.count > 40
}

export async function GET(request: Request) {
  const ip = request.headers.get('x-forwarded-for') || 'local'
  if (rateLimited(ip)) {
    return NextResponse.json({ suggestions: [], error: 'rate_limited' }, { status: 429 })
  }
  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim()
  if (q.length < 2) {
    return NextResponse.json({ suggestions: [] })
  }
  const suggestions = await suggestLocations(q, { limit: 6 })
  return NextResponse.json({ suggestions })
}
