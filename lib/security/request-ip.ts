/**
 * Best-effort client IP for rate limiting.
 * On Vercel, prefer platform headers — never trust a client-spoofable left hop alone.
 */
export function clientIpFromRequest(request: Request): string {
  const vercelForwarded = request.headers.get('x-vercel-forwarded-for')
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }

  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)

  // Vercel always sets platform headers; ignore client-controlled x-forwarded-for there.
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return 'vercel-unknown'
  }

  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }

  return 'local'
}
