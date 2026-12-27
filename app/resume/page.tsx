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
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <ResumeEntryInner user={null} isLoaded />
  }
  return <ResumeEntryWithClerk />
}

function ResumeEntryWithClerk() {
  const { user, isLoaded } = useUser()
  return <ResumeEntryInner user={user} isLoaded={isLoaded} />
}

function ResumeEntryInner({
  user,
  isLoaded,
}: {
  user: unknown
  isLoaded: boolean
}) {
  const router = useRouter()
  const { t } = useLanguage()

  useEffect(() => {
    if (!isLoaded) return
    if (!user) {
      router.replace('/auth/login')
      return
    }
    router.replace('/dashboard/resume')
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
