import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/applications(.*)',
  '/resume(.*)',
  '/settings(.*)',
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

const bypassAuth = process.env.E2E_AUTH_BYPASS === '1'

export default bypassAuth
  ? function proxy(_req: NextRequest) {
      return NextResponse.next()
    }
  : clerkMiddleware(async (auth, req) => {
      const session = await auth()
      if (session.userId && isSignedInRedirectRoute(req)) {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }
      if (isProtectedRoute(req)) {
        await auth.protect({
          unauthenticatedUrl: new URL('/auth/login', req.url).toString(),
        })
      }
    })

/**
 * Clerk runs on auth/app/API surfaces and interview (for signed-in redirects).
 * Marketing pages stay out of the matcher so public Lighthouse is not capped
 * by *.clerk.accounts.dev cookies.
 */
export const config = {
  matcher: [
    '/dashboard(.*)',
    '/applications(.*)',
    '/resume(.*)',
    '/settings(.*)',
    '/interview',
    '/interview/(.*)',
    '/auth(.*)',
    '/sign-in(.*)',
    '/check-email(.*)',
    '/api(.*)',
    '/trpc(.*)',
  ],
}
