'use client'

import { AppShell } from '@/components/app-shell'
import { LiveInterviewPanel } from '@/components/live-interview-panel'

/**
 * Public fixture so Playwright can start text practice without Clerk.
 * The interview APIs stay mocked or return a signed-out error in local runs.
 */
export default function E2ETextInterviewPage() {
  return (
    <AppShell>
      <div className="hm-wrap pt-6">
        <LiveInterviewPanel
          applicationId="e2e-text-interview"
          jobTitle="Marketing Intern"
          company="NCS"
        />
      </div>
    </AppShell>
  )
}
