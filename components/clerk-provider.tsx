'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

type ClerkBootState = {
  /**
   * When marketing may mount Clerk auth islands.
   * App routes are always ready; marketing waits for a session cookie or auth CTA.
   */
  ready: boolean
  /**
   * Session cookie suggests a signed-in visitor — keep the nav auth slot reserved
   * (no Login/Get started flash) until Clerk confirms.
   */
  expectSession: boolean
  /** Force auth islands (e.g. Login / Get started click). */
  ensureReady: () => void
}

const ClerkBootContext = createContext<ClerkBootState>({
  ready: true,
  expectSession: false,
  ensureReady: () => undefined,
})

export function useClerkBoot() {
  return useContext(ClerkBootContext)
}

function pathNeedsEagerClerk(pathname: string): boolean {
  return (
    pathname.startsWith('/auth') ||
    pathname.startsWith('/sign-in') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/applications') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/resume') ||
    pathname.startsWith('/interview') ||
    pathname.startsWith('/research') ||
    pathname.startsWith('/jobs') ||
    pathname.startsWith('/e2e')
  )
}

export function hasSessionCookieHint(): boolean {
  if (typeof document === 'undefined') return false
  const match = document.cookie.match(/(?:^|; )__client_uat=([^;]*)/)
  if (!match) return false
  const value = decodeURIComponent(match[1] || '').trim()
  return value !== '' && value !== '0'
}

/** Lazy ClerkProvider for app routes — keeps @clerk/nextjs off the marketing graph. */
const EagerClerkTree = dynamic(() => import('@/components/clerk-eager-tree'), {
  ssr: true,
})

/** Lazy island wrapper — only downloads clerk-js when an auth CTA or session needs it. */
const MarketingClerkIslandInner = dynamic(
  () => import('@/components/marketing-clerk-island'),
  { ssr: false }
)

/**
 * App routes: wrap the tree in ClerkProvider from first paint (async chunk).
 * Marketing: never wrap page children — auth UI mounts as isolated islands
 * so Search / first interaction cannot remount the page, and clerk-js stays
 * off the critical path for signed-out Lighthouse.
 */
export function AppClerkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/'
  const eager = pathNeedsEagerClerk(pathname)
  const [forced, setForced] = useState(false)
  // Always false on first render so SSR and the client hydration pass match; layout effect
  // promotes to true when a session cookie hint is present.
  const [sessionReady, setSessionReady] = useState(false)

  const ensureReady = useCallback(() => {
    setForced(true)
  }, [])

  // Layout effect: reserve the signed-in nav slot before paint (useEffect was ~176–293ms CLS).
  const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
  useIsomorphicLayoutEffect(() => {
    if (eager || forced) return
    if (hasSessionCookieHint()) {
      setSessionReady(true)
    }
  }, [eager, forced])

  // Marketing islands only after session hint or auth CTA — never on arbitrary
  // pointerdown (that remounted the whole page when ClerkProvider was conditional).
  const ready = eager || forced || sessionReady
  const expectSession = sessionReady || (eager && hasSessionCookieHint())
  const value = useMemo(
    () => ({ ready, expectSession, ensureReady }),
    [ready, expectSession, ensureReady]
  )

  return (
    <ClerkBootContext.Provider value={value}>
      {eager ? <EagerClerkTree>{children}</EagerClerkTree> : children}
    </ClerkBootContext.Provider>
  )
}

/** ClerkProvider scoped to marketing auth islands — does not wrap page content. */
export function MarketingClerkIsland({ children }: { children: ReactNode }) {
  return <MarketingClerkIslandInner>{children}</MarketingClerkIslandInner>
}
