'use client'

import { AppShell } from '@/components/app-shell'
import { TrackerBoard } from '@/components/tracker-board'
import '@/app/marketing.css'

export default function TrackerPage() {
  return (
    <AppShell mainClassName="hm-wrap hm-dash">
      <TrackerBoard />
    </AppShell>
  )
}
