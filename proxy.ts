import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { e2eAuthBypassEnabled } from '@/lib/security/is-production'

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/applications(.*)',
  '/resume(.*)',
  '/settings(.*)',
  '/admin(.*)',
  '/api/admin(.*)',
  '/api/applications(.*)',
  '/api/interview(.*)',
  '/api/jobs/match(.*)',
  '/api/jobs/resume(.*)',
  '/api/jobs/outreach(.*)',
  '/api/jobs/cold-email(.*)',
  '/api/resume(.*)',
  '/api/profile(.*)',
])

const isSignedInRedirectRoute = createRouteMatcher(['/auth(.*)', '/sign-in(.*)'])

const bypassAuth = e2eAuthBypassEnabled()

function plainSignInRedirect(req: NextRequest) {
  if (req.nextUrl.pathname !== '/sign-in') return null
  if (req.nextUrl.searchParams.get('__clerk_ticket')) return null
  return NextResponse.redirect(new URL('/auth/login', req.url))
}

const clerkProxy = clerkMiddleware(async (auth, req) => {
      const session = await auth()
      if (session.userId && isSignedInRedirectRoute(req)) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
      if (isProtectedRoute(req)) {
        await auth.protect({
          unauthenticatedUrl: new URL('/auth/login', req.url).toString(),
        })
      }
      // Signed-out login/signup shells are identical for every visitor.
      // Cache them at the edge; signed-in users are redirected above.
      if (
        !session.userId &&
        req.method === 'GET' &&
        (req.nextUrl.pathname === '/auth/login' || req.nextUrl.pathname === '/auth/signup')
      ) {
        const res = NextResponse.next()
        res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
        return res
      }
    })

export default function proxy(req: NextRequest, event: unknown) {
  const early = plainSignInRedirect(req)
  if (early) return early
  if (bypassAuth) return NextResponse.next()
  return clerkProxy(req, event as never)
}

/**
 * Clerk runs on auth/app/API surfaces.
 * Marketing pages stay out of the matcher so public Lighthouse is not capped
 * by *.clerk.accounts.dev cookies.
 */
export const config = {
  matcher: [
    '/dashboard(.*)',
    '/applications(.*)',
    '/resume(.*)',
    '/settings(.*)',
    '/admin(.*)',
    '/auth(.*)',
    '/sign-in(.*)',
    '/check-email(.*)',
    '/api(.*)',
    '/trpc(.*)',
  ],
}
