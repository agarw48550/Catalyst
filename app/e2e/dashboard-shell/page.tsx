'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { ArrowLeft, Briefcase, Plus, Search } from 'lucide-react'
import { AppShell } from '@/components/app-shell'
import { JobApplicationForm } from '@/components/job-application-form'

/**
 * Public contrast fixture for Playwright + axe (not Clerk-protected).
 * Mirrors /dashboard, /dashboard/find, and /dashboard/new shell chrome.
 * ?view=home|find|new
 */
function ShellViews() {
  const params = useSearchParams()
  const view = params.get('view') || 'home'

  if (view === 'find') {
    return (
      <AppShell mainClassName="">
        <div className="hm-wrap pt-6">
          <Link href="/e2e/dashboard-shell?view=home" className="hm-btn hm-btn--ghost">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
        <div className="hm-jobs">
          <section className="hm-wrap">
            <div className="hm-page-hero">
              <h1>Find a job or internship</h1>
              <p className="lead">Choose filters, then find matches.</p>
            </div>
            <div className="hm-jobs__panel">
              <form
                className="hm-jobs__form"
                onSubmit={(event) => {
                  event.preventDefault()
                }}
              >
                <label>
                  Field or role
                  <input name="field" defaultValue="data analyst" />
                </label>
                <label>
                  Location
                  <input name="location" placeholder="City or Remote" />
                </label>
                <label>
                  Skills you want to use
                  <input name="skills" placeholder="SQL, Excel" />
                </label>
                <button type="submit" className="hm-btn hm-btn--primary">
                  Find matches
                </button>
              </form>
              <p className="hm-dash__note">Tap one option to continue.</p>
            </div>
          </section>
        </div>
      </AppShell>
    )
  }

  if (view === 'new') {
    return (
      <AppShell>
        <Link href="/e2e/dashboard-shell?view=home" className="hm-btn hm-btn--ghost">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </Link>
        <div className="hm-dash__form-card">
          <JobApplicationForm />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <section className="hm-dash__hero">
        <div>
          <p className="hm-dash__kicker">Your jobs</p>
          <h1>Welcome, Ayaan</h1>
          <p className="hm-dash__lead">
            Save the roles you want. Open one to draft a resume, then practice the interview.
          </p>
          <p className="hm-dash__note">A saved job stays until you remove it or clear storage.</p>
        </div>
        <div className="hm-dash__actions">
          <Link href="/e2e/dashboard-shell?view=find" className="hm-btn hm-btn--primary">
            <Search className="h-5 w-5" aria-hidden="true" />
            Find a job/internship
          </Link>
          <Link href="/e2e/dashboard-shell?view=new" className="hm-btn">
            <Plus className="h-5 w-5" aria-hidden="true" />
            Add a job/internship
          </Link>
        </div>
      </section>
      <ol className="hm-dash__steps">
        <li>Find or add a role</li>
        <li>Draft a resume for that role</li>
        <li>Practice the interview</li>
      </ol>
      <section className="hm-dash__empty">
        <Briefcase className="h-10 w-10" aria-hidden="true" />
        <h2>No saved jobs yet</h2>
        <p>Tap one option to continue.</p>
      </section>
      <div className="hm-dash__notice" role="status">
        Saved jobs are paused in this preview (cloud storage is not connected). You can still search
        and try the other tools.
      </div>
    </AppShell>
  )
}

export default function E2EDashboardShellPage() {
  return (
    <Suspense fallback={<div className="hm-app-shell hm-dash hm-dash--status">Loading shell…</div>}>
      <ShellViews />
    </Suspense>
  )
}
