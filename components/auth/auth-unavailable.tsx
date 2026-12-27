import Link from 'next/link'
import { BlueprintStage } from '@/components/blueprint-stage'
import '@/app/marketing.css'

export function clerkPublishableKeyConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
}

export function AuthUnavailable({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  return (
    <div className="hm-site hm-auth">
      <BlueprintStage />
      <div className="hm-auth__wrap">
        <Link href="/" className="hm-auth__back">
          Back to Home
        </Link>
        <main id="main-content" className="hm-auth__sheet">
          <p className="hm-auth__kicker">Catalyst account</p>
          <h1>{mode === 'sign-up' ? 'Sign-up is not ready yet' : 'Sign-in is not ready yet'}</h1>
          <p className="hm-auth__lead">
            This environment is missing Clerk keys, so accounts cannot open here. You can still
            search jobs and watch the product walkthrough.
          </p>
          <div className="hm-hero__actions" style={{ marginTop: '1.25rem' }}>
            <Link href="/jobs" className="hm-btn hm-btn--primary">
              Search jobs
            </Link>
            <Link href="/pitch" className="hm-btn">
              Watch the pitch
            </Link>
          </div>
        </main>
      </div>
    </div>
  )
}
