import { NextRequest, NextResponse } from 'next/server'
import { getApiLogs } from '@/lib/logger'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { debugRoutesEnabled } = await import('@/lib/security/is-production')
    if (!debugRoutesEnabled()) {
      return NextResponse.json(
        { error: 'Debug dashboard is not enabled' },
        { status: 403 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const service = searchParams.get('service') || undefined
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    const logs = await getApiLogs({ service, limit, offset })

    return NextResponse.json({ logs, count: logs.length })
  } catch (error: unknown) {
    console.error('Failed to fetch API logs')
    return NextResponse.json(
      { error: 'Failed to fetch logs' },
      { status: 500 }
    )
  }
}
