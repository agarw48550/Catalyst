'use client'

import { ClerkLoaded, ClerkLoading, UserProfile } from '@clerk/nextjs'
import { AppShell } from '@/components/app-shell'
import { ProfileAgeSettings } from '@/components/profile-age-settings'
import { useLanguage } from '@/lib/i18n/context'

function SettingsProfileSkeleton() {
  return (
    <div
      className="w-full max-w-3xl animate-pulse rounded-2xl border border-border bg-card p-6"
      role="status"
      aria-live="polite"
    >
      <div className="mb-6 h-6 w-40 rounded bg-muted" />
      <div className="space-y-4">
        <div className="h-12 rounded-xl bg-muted" />
        <div className="h-12 rounded-xl bg-muted" />
        <div className="h-24 rounded-xl bg-muted" />
      </div>
      <span className="sr-only">Loading account settings</span>
    </div>
  )
}

export default function SettingsPage() {
  const { t } = useLanguage()

  return (
    <AppShell mainProps={{ style: { paddingBottom: '3rem' } }}>
      <section className="hm-dash__hero" style={{ marginBottom: '1.5rem' }}>
        <div>
          <p className="hm-dash__kicker">{t('settings.badge')}</p>
          <h1>{t('dash.settings')}</h1>
          <p className="hm-dash__lead">{t('dash.settingsDesc')}</p>
        </div>
      </section>
      <div className="hm-settings-stack mx-auto flex w-full max-w-3xl flex-col items-stretch px-1 sm:px-0">
        <ProfileAgeSettings />
        <div className="flex min-w-0 justify-center overflow-x-clip">
          <ClerkLoading>
            <SettingsProfileSkeleton />
          </ClerkLoading>
          <ClerkLoaded>
            <UserProfile
              routing="path"
              path="/settings"
              appearance={{
                elements: {
                  rootBox: 'w-full max-w-3xl',
                  cardBox: 'shadow-none border border-border rounded-2xl overflow-hidden bg-card text-card-foreground',
                  navbar: 'border-b border-border p-4 md:border-b-0 md:border-r md:min-w-[12rem]',
                  navbarButton: 'justify-start',
                  scrollBox: 'gap-6 p-4 md:p-6',
                  pageScrollBox: 'flex flex-col gap-6',
                  headerTitle: 'text-xl font-semibold tracking-tight block w-full mb-1 text-foreground',
                  headerSubtitle: 'text-sm text-muted-foreground block w-full mb-4',
                  profileSection: 'flex flex-col gap-3 py-4 border-t border-border first:border-t-0',
                  profileSectionTitle: 'w-full',
                  profileSectionTitleText: 'text-base font-semibold block w-full text-foreground',
                  profileSectionContent: 'w-full min-w-0 max-w-full break-words',
                  profileSectionPrimaryButton: 'max-w-full',
                  accordionTriggerButton: 'max-w-full text-left',
                  identityPreviewText: 'max-w-full break-words [overflow-wrap:anywhere]',
                  identityPreviewEditButton: 'shrink-0',
                },
              }}
            />
          </ClerkLoaded>
        </div>
      </div>
    </AppShell>
  )
}
