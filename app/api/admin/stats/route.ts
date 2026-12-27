import { NextResponse } from 'next/server'
import { getAdminAccess } from '@/lib/auth/admin'
import { loadAdminDashboardStats, sanitizeAdminDashboardStats } from '@/lib/admin/stats'

export const dynamic = 'force-dynamic'

function notFound() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 })
}

export async function GET() {
  const access = await getAdminAccess()
  if (!access.ok) return notFound()

  try {
    const stats = sanitizeAdminDashboardStats(await loadAdminDashboardStats())
    return NextResponse.json(stats, {
      headers: {
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[admin] failed to load stats', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Could not load admin stats' }, { status: 500 })
  }
}
