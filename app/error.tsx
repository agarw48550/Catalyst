'use client'

import Link from 'next/link'
import { useEffect } from 'react'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main id="main-content" className="hm-wrap" style={{ paddingBlock: '4rem' }}>
      <h1>Something went wrong</h1>
      <p className="lead">Catalyst could not load this page. You can try again or go home.</p>
      <div className="hm-hero__actions" style={{ marginTop: '1.5rem' }}>
        <button type="button" className="hm-btn hm-btn--primary" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/" className="hm-btn hm-btn--ghost">
          Back to home
        </Link>
      </div>
    </main>
  )
}
