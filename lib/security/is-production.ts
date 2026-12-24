/** True for Vercel production or NODE_ENV=production. */
export function isProductionRuntime(): boolean {
  if (process.env.VERCEL_ENV === 'production') return true
  if (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview' && process.env.VERCEL_ENV !== 'development') {
    return true
  }
  return false
}

/** E2E auth bypass must never work in production builds or Vercel production. */
export function e2eAuthBypassEnabled(): boolean {
  if (process.env.VERCEL_ENV === 'production') return false
  if (process.env.NODE_ENV === 'production') return false
  return process.env.E2E_AUTH_BYPASS === '1'
}

/** Debug API routes: require explicit flag and never run in production. */
export function debugRoutesEnabled(): boolean {
  if (isProductionRuntime()) return false
  return process.env.NEXT_PUBLIC_ENABLE_DEBUG_DASHBOARD === 'true'
}
