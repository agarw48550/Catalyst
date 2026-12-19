'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import { Plus, Briefcase, Loader2, ArrowRight, Search } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { BlueprintStage } from '@/components/blueprint-stage'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LANG_LABELS, useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/translations'
import '@/app/marketing.css'

interface ApplicationSummary {
  id: string
  job_title: string
  company: string
  language: string
  resume_text?: string | null
  listing_kind?: string | null
  updated_at?: string
}

export default function DashboardPage() {
  const { user, isLoaded } = useUser()
  const { t } = useLanguage()
  const [applications, setApplications] = useState<ApplicationSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchApplications() {
      try {
        const res = await fetch('/api/applications')
        if (!res.ok) {
          const payload = await res.json()
          throw new Error(payload.error || t('dash.loadError'))
        }
        const data = await res.json()
        setApplications(data.applications ?? [])
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t('dash.loadError'))
      } finally {
        setLoading(false)
      }
    }

    if (isLoaded && user) {
      fetchApplications()
    } else if (isLoaded) {
      setLoading(false)
    }
  }, [isLoaded, user, t])

  const displayName = user?.firstName || user?.fullName || user?.primaryEmailAddress?.emailAddress?.split('@')[0] || 'there'

  if (!isLoaded || loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background" role="status">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">{t('dash.loading')}</p>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background">
      <BlueprintStage quiet />
      <AppHeader />

      <main id="main-content" className="container mx-auto px-4 py-8 sm:py-12">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--color-mint-deep)]">{t('apps.badge')}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              {t('dash.welcome')}, <span className="gradient-text">{displayName}</span>
            </h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">{t('apps.dashboardDesc')}</p>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t('dash.savedNote')}</p>
          </div>
          <div className="grid w-full grid-cols-1 gap-3 sm:flex sm:w-auto sm:flex-wrap">
            <Link href="/dashboard/find" className="hm-btn hm-btn--primary w-full sm:w-auto">
              <Search className="h-5 w-5" aria-hidden="true" />
              {t('dash.findJob')}
            </Link>
            <Link href="/dashboard/new" className="hm-btn w-full sm:w-auto">
              <Plus className="h-5 w-5" aria-hidden="true" />
              {t('dash.addJob')}
            </Link>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-md bg-destructive/10 p-4 text-sm text-destructive" role="alert">{t('interview.error')}: {error}</div>
        )}

        {applications.length === 0 ? (
          <Card className="border-dashed border-2">
            <CardContent className="flex flex-col items-center py-16 text-center">
              <Briefcase className="h-12 w-12 text-muted-foreground mb-4" />
              <h2 className="text-xl font-bold">{t('apps.emptyTitle')}</h2>
              <p className="mt-2 max-w-md text-muted-foreground">{t('apps.emptyDesc')}</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link href="/dashboard/find" className="hm-btn hm-btn--primary">
                  {t('dash.findJob')}
                </Link>
                <Link href="/dashboard/new" className="hm-btn">
                  {t('dash.addJob')}
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {applications.map((app) => {
              const hasResume = Boolean(app.resume_text?.trim())
              return (
                <Link key={app.id} href={`/applications/${app.id}`}>
                  <Card className="h-full border border-[var(--color-rule)] bg-[var(--color-card)] shadow-[var(--shadow-card)]">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg">{app.job_title}</CardTitle>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                          {LANG_LABELS[app.language as Language] || app.language}
                        </span>
                      </div>
                      <CardDescription className="font-medium text-foreground/80">{app.company}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--color-ink-2)]">
                        {hasResume ? t('dash.resumeReady') : t('dash.resumeNeeded')}
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
