'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import { Loader2 } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { useLanguage } from '@/lib/i18n/context'

/**
 * Signed-in entry for resume work: open the first saved job that still needs a resume,
 * otherwise send people to add a job.
 */
export default function ResumeEntryPage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  const { t } = useLanguage()

  useEffect(() => {
    if (!isLoaded) return
    if (!user) {
      router.replace('/auth/login')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/applications')
        const data = await res.json().catch(() => ({}))
        const apps = Array.isArray(data.applications) ? data.applications : []
        const needsResume = apps.find((app: { resume_text?: string | null }) => !app.resume_text?.trim())
        const target = needsResume || apps[0]
        if (!cancelled) {
          router.replace(target ? `/applications/${target.id}` : '/dashboard/new')
        }
      } catch {
        if (!cancelled) router.replace('/dashboard/new')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isLoaded, user, router])

  return (
    <AppShell mainClassName="hm-wrap hm-dash">
      <div className="hm-dash__empty hm-dash__empty--inline" role="status">
        <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
        <p>{t('dash.loading')}</p>
        <Link href="/dashboard" className="hm-btn">
          {t('apps.backToDashboard')}
        </Link>
      </div>
    </AppShell>
  )
}
