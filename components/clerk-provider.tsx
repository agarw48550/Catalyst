'use client'

import { ClerkProvider } from '@clerk/nextjs'
import { usePathname } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

type ClerkBootState = {
  /** True once Clerk JS may be treated as available for interactive auth UI. */
  ready: boolean
  /** Force auth UI to treat Clerk as ready (e.g. auth CTA click). */
  ensureReady: () => void
}

const ClerkBootContext = createContext<ClerkBootState>({
  ready: true,
  ensureReady: () => undefined,
})

export function useClerkBoot() {
  return useContext(ClerkBootContext)
}

function pathNeedsEagerClerk(pathname: string): boolean {
  return (
    pathname.startsWith('/auth') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/applications') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/resume') ||
    pathname.startsWith('/interview') ||
    pathname.startsWith('/research') ||
    pathname.startsWith('/e2e')
  )
}

function hasSessionCookieHint(): boolean {
  if (typeof document === 'undefined') return false
  const match = document.cookie.match(/(?:^|; )__client_uat=([^;]*)/)
  if (!match) return false
  const value = decodeURIComponent(match[1] || '').trim()
  return value !== '' && value !== '0'
}

/**
 * Shared Clerk provider. ClerkProvider always wraps the tree so React never
 * remounts the page when marketing auth finishes loading (CLS fix).
 * Marketing still defers interactive Clerk UI via `ready` until idle/interaction.
 */
export function AppClerkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/'
  const eager = pathNeedsEagerClerk(pathname)
  const [forced, setForced] = useState(false)
  const [idleReady, setIdleReady] = useState(false)

  const ensureReady = useCallback(() => {
    setForced(true)
  }, [])

  useEffect(() => {
    if (eager || forced) return
    if (hasSessionCookieHint()) {
      setForced(true)
      return
    }

    // Marketing: never idle-boot Clerk. Idle/Lighthouse would swap auth UI
    // mid-load and cause CLS. Only arm after a real user gesture.
    const onInteract = () => setIdleReady(true)
    window.addEventListener('pointerdown', onInteract, { once: true, passive: true })
    window.addEventListener('keydown', onInteract, { once: true })

    return () => {
      window.removeEventListener('pointerdown', onInteract)
      window.removeEventListener('keydown', onInteract)
    }
  }, [eager, forced])

  const ready = eager || forced || idleReady
  const value = useMemo(() => ({ ready, ensureReady }), [ready, ensureReady])

  return (
    <ClerkBootContext.Provider value={value}>
      <ClerkProvider
        signInUrl="/auth/login"
        signUpUrl="/auth/signup"
        signInFallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/dashboard"
      >
        {children}
      </ClerkProvider>
    </ClerkBootContext.Provider>
  )
}
