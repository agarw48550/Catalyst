'use client'

import { UserProfile } from '@clerk/nextjs'
import { AppHeader } from '@/components/app-header'
import { BlueprintStage } from '@/components/blueprint-stage'
import { useLanguage } from '@/lib/i18n/context'
import '@/app/marketing.css'

export default function SettingsPage() {
  const { t } = useLanguage()

  return (
    <div className="relative min-h-screen bg-background">
      <BlueprintStage quiet />
      <AppHeader />
      <main id="main-content" className="hm-wrap hm-dash" style={{ paddingBottom: '3rem' }}>
        <section className="hm-dash__hero" style={{ marginBottom: '1.5rem' }}>
          <div>
            <p className="hm-dash__kicker">{t('apps.badge')}</p>
            <h1>{t('dash.settings')}</h1>
            <p className="hm-dash__lead">{t('dash.settingsDesc')}</p>
          </div>
        </section>
        <div className="flex justify-center">
          <UserProfile
            routing="path"
            path="/settings"
            appearance={{
              elements: {
                rootBox: 'w-full max-w-3xl',
                cardBox: 'shadow-none border border-border rounded-2xl',
              },
            }}
          />
        </div>
      </main>
    </div>
  )
}
