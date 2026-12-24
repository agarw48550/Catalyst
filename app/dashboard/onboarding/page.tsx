'use client'

import { AppShell } from '@/components/app-shell'
import { OnboardingWizard } from '@/components/onboarding-wizard'
import '@/app/marketing.css'

export default function DashboardOnboardingPage() {
  return (
    <AppShell mainClassName="hm-wrap hm-onboarding-wrap">
      <OnboardingWizard />
    </AppShell>
  )
}