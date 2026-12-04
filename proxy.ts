import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/applications(.*)',
  '/resume(.*)',
  '/api/applications(.*)',
  '/api/interview(.*)',
])

const bypassAuth = process.env.E2E_AUTH_BYPASS === '1'

export default bypassAuth
  ? function proxy(_req: NextRequest) {
      return NextResponse.next()
    }
  : clerkMiddleware(async (auth, req) => {
      if (isProtectedRoute(req)) await auth.protect()
    })

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes (required so auth() works in route handlers)
    '/(api|trpc)(.*)',
  ],
}
