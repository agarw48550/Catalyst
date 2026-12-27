import { notFound } from 'next/navigation'
import { AppShell } from '@/components/app-shell'
import { getAdminAccess } from '@/lib/auth/admin'
import { loadAdminDashboardStats, sanitizeAdminDashboardStats } from '@/lib/admin/stats'
import { AdminDashboard } from './admin-dashboard'
import './admin.css'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
}

export default async function AdminPage() {
  const access = await getAdminAccess()
  if (!access.ok) notFound()

  const stats = sanitizeAdminDashboardStats(await loadAdminDashboardStats())

  return (
    <AppShell>
      <section className="hm-dash__hero">
        <div>
          <p className="hm-dash__kicker">Admin</p>
          <h1>Catalyst health</h1>
          <p className="hm-dash__lead">
            Sign-ups, usage, AI jobs, and service status. This page is only available to admins.
          </p>
        </div>
      </section>
      <AdminDashboard initial={stats} />
    </AppShell>
  )
}
