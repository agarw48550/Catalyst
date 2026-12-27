'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useClerk, useSignIn } from '@clerk/nextjs'

/** QA ticket entry: /sign-in?__clerk_ticket=... */
function SignInTicketInner() {
  const router = useRouter()
  const params = useSearchParams()
  const clerk = useClerk()
  const { signIn } = useSignIn()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ticket = params.get('__clerk_ticket')
    if (!ticket || !clerk.loaded || !signIn) return
    let cancelled = false
    void (async () => {
      const attempt = await signIn.ticket({ ticket })
      if (cancelled) return
      if (attempt.error) {
        setError(attempt.error.message || 'Could not sign in with that ticket.')
        return
      }
      if (signIn.status === 'complete') {
        await signIn.finalize({
          navigate: () => {
            router.replace('/dashboard')
          },
        })
        return
      }
      setError('Sign-in ticket did not complete.')
    })()
    return () => {
      cancelled = true
    }
  }, [clerk.loaded, params, router, signIn])

  return (
    <main id="main-content" className="mx-auto flex min-h-[50vh] max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-xl font-semibold">Signing in</h1>
      <p className="text-sm text-muted-foreground">
        {error || 'Finishing sign-in…'}
      </p>
    </main>
  )
}

export default function SignInTicketPage() {
  return (
    <Suspense fallback={<main id="main-content" className="p-6" role="status">Signing in…</main>}>
      <SignInTicketInner />
    </Suspense>
  )
}
