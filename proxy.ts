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
  '/api/profile(.*)',
])

const bypassAuth = process.env.E2E_AUTH_BYPASS === '1'

export default bypassAuth
  ? function proxy(_req: NextRequest) {
      return NextResponse.next()
    }
  : clerkMiddleware(async (auth, req) => {
      if (isProtectedRoute(req)) await auth.protect()
    })

/**
 * Clerk runs only on auth/app/API surfaces — not on marketing pages —
 * so public Lighthouse Best Practices is not capped by *.clerk.accounts.dev cookies.
 */
export const config = {
  matcher: [
    '/dashboard(.*)',
    '/applications(.*)',
    '/resume(.*)',
    '/settings(.*)',
    '/auth(.*)',
    '/check-email(.*)',
    '/api(.*)',
    '/trpc(.*)',
  ],
}
