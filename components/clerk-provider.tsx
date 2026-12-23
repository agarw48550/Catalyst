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
  /** True once ClerkProvider is mounted (marketing may defer). */
  ready: boolean
  /** Force Clerk to boot immediately (e.g. auth CTA click). */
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
 * Shared Clerk provider. On marketing routes without a session hint, defer
 * mounting ClerkProvider (and thus clerk-js) until idle or first interaction.
 * App/auth routes boot Clerk immediately so hooks work on first paint.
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

    let cancelled = false
    const boot = () => {
      if (!cancelled) setIdleReady(true)
    }

    const ric = window.requestIdleCallback?.bind(window)
    let idleId: number | undefined
    let timer: number | undefined
    if (ric) {
      idleId = ric(boot, { timeout: 4500 })
    } else {
      timer = window.setTimeout(boot, 2200)
    }

    const onInteract = () => boot()
    window.addEventListener('pointerdown', onInteract, { once: true, passive: true })
    window.addEventListener('keydown', onInteract, { once: true })

    return () => {
      cancelled = true
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId)
      if (timer !== undefined) window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onInteract)
      window.removeEventListener('keydown', onInteract)
    }
  }, [eager, forced])

  const ready = eager || forced || idleReady
  const value = useMemo(() => ({ ready, ensureReady }), [ready, ensureReady])

  return (
    <ClerkBootContext.Provider value={value}>
      {ready ? (
        <ClerkProvider
          signInUrl="/auth/login"
          signUpUrl="/auth/signup"
          signInFallbackRedirectUrl="/dashboard"
          signUpFallbackRedirectUrl="/dashboard"
        >
          {children}
        </ClerkProvider>
      ) : (
        children
      )}
    </ClerkBootContext.Provider>
  )
}
