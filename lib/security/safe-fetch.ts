import dns from 'node:dns/promises'
import net from 'node:net'
import { isHttpUrl } from './http-url'

export class SafeFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SafeFetchError'
  }
}

const DEFAULT_TIMEOUT_MS = 8_000
const DEFAULT_MAX_BYTES = 1_500_000
const DEFAULT_MAX_REDIRECTS = 3

/** Optional DNS override for unit tests. Production always uses real DNS. */
export type HostLookupFn = (hostname: string) => Promise<string[]>

function stripBrackets(host: string): string {
  return host.trim().toLowerCase().replace(/^\[|\]$/g, '')
}

/** ::ffff:127.0.0.1 and URL-normalized ::ffff:7f00:1 → dotted IPv4. */
export function ipv4FromMappedV6(host: string): string | null {
  const normalized = stripBrackets(host)
  const dotted = normalized.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i)
  if (dotted?.[1]) return dotted[1]
  const hex = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i)
  if (!hex) return null
  const hi = Number.parseInt(hex[1], 16)
  const lo = Number.parseInt(hex[2], 16)
  if (!Number.isFinite(hi) || !Number.isFinite(lo)) return null
  return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`
}

function ipv4Bytes(ip: string): [number, number, number, number] | null {
  if (net.isIP(ip) !== 4) return null
  const parts = ip.split('.').map((part) => Number(part))
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null
  }
  return parts as [number, number, number, number]
}

/** True for private, loopback, link-local, metadata, CGNAT, and mapped forms. */
export function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = stripBrackets(ip)
  if (!normalized) return true

  const mapped = ipv4FromMappedV6(normalized)
  if (mapped) return isPrivateOrBlockedIp(mapped)

  if (normalized === '::' || normalized === '::1') return true
  if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true
  }

  const v4 = ipv4Bytes(normalized)
  if (v4) {
    const [a, b] = v4
    if (a === 10) return true
    if (a === 127) return true
    if (a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
    if (a === 198 && (b === 18 || b === 19)) return true // RFC 2544 / sinkhole
    return false
  }

  if (net.isIP(normalized) === 6) {
    if (normalized === '::1') return true
    // IPv4-mapped may appear without going through ipv4FromMappedV6 if unusual.
    return false
  }

  return true
}

async function defaultLookup(hostname: string): Promise<string[]> {
  const looked = await dns.lookup(hostname, { all: true, verbatim: true })
  return looked.map((entry) => entry.address)
}

async function assertPublicHostname(hostname: string, lookupFn: HostLookupFn): Promise<void> {
  const host = stripBrackets(hostname)
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new SafeFetchError('Blocked host')
  }

  if (net.isIP(host) || ipv4FromMappedV6(host)) {
    if (isPrivateOrBlockedIp(host)) throw new SafeFetchError('Blocked IP')
    return
  }

  let records: string[]
  try {
    records = await lookupFn(host)
  } catch {
    throw new SafeFetchError('DNS lookup failed')
  }
  if (!records.length) throw new SafeFetchError('DNS lookup failed')
  for (const address of records) {
    if (isPrivateOrBlockedIp(address)) throw new SafeFetchError('Blocked IP')
  }
}

async function bufferedFromMethods(response: Response, maxBytes: number): Promise<ArrayBuffer> {
  if (typeof response.arrayBuffer === 'function') {
    try {
      const buf = await response.arrayBuffer()
      if (buf.byteLength > maxBytes) throw new SafeFetchError('Response too large')
      return buf
    } catch (error) {
      if (error instanceof SafeFetchError) throw error
    }
  }
  if (typeof response.text === 'function') {
    const text = await response.text()
    const encoded = new TextEncoder().encode(text)
    if (encoded.byteLength > maxBytes) throw new SafeFetchError('Response too large')
    return encoded.buffer
  }
  return new ArrayBuffer(0)
}

async function readBodyWithCap(response: Response, maxBytes: number): Promise<ArrayBuffer> {
  const stream = response.body as ReadableStream<Uint8Array> | null | undefined
  if (!stream || typeof stream.getReader !== 'function') {
    return bufferedFromMethods(response, maxBytes)
  }
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > maxBytes) {
      try {
        await reader.cancel()
      } catch {
        /* ignore */
      }
      throw new SafeFetchError('Response too large')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out.buffer
}

export type SafeFetchOptions = {
  method?: 'GET' | 'HEAD' | 'POST'
  headers?: HeadersInit
  body?: BodyInit | null
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  /** Injected fetch for tests. DNS + private-IP checks still run on every hop. */
  fetchImpl?: typeof fetch
  /** Injected DNS for tests. Defaults to real dns.lookup. */
  lookupFn?: HostLookupFn
}

/**
 * Fetch that only allows http(s), rejects private/metadata IPs (including after DNS),
 * re-validates each redirect hop, and caps time + body size.
 */
export async function safeFetch(inputUrl: string, options: SafeFetchOptions = {}): Promise<Response> {
  if (!isHttpUrl(inputUrl)) throw new SafeFetchError('Only http(s) URLs are allowed')

  const fetchImpl = options.fetchImpl ?? fetch
  const lookupFn = options.lookupFn ?? defaultLookup
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS

  let current = inputUrl
  let redirects = 0

  while (true) {
    const parsed = new URL(current)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new SafeFetchError('Only http(s) URLs are allowed')
    }
    if (parsed.username || parsed.password) throw new SafeFetchError('Credentials in URL are blocked')
    await assertPublicHostname(parsed.hostname, lookupFn)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response: Response
    try {
      response = await fetchImpl(current, {
        method: options.method || 'GET',
        headers: options.headers,
        body: redirects === 0 ? options.body : undefined,
        redirect: 'manual',
        signal: controller.signal,
      })
    } catch (error) {
      clearTimeout(timer)
      if (error instanceof SafeFetchError) throw error
      throw new SafeFetchError(error instanceof Error ? error.message : 'Fetch failed')
    } finally {
      clearTimeout(timer)
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location) throw new SafeFetchError('Redirect without location')
      redirects += 1
      if (redirects > maxRedirects) throw new SafeFetchError('Too many redirects')
      current = new URL(location, current).toString()
      if (!isHttpUrl(current)) throw new SafeFetchError('Redirect target blocked')
      continue
    }

    const buffer = await readBodyWithCap(response, maxBytes)
    const wrapped = new Response(buffer, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
    const finalUrl = typeof response.url === 'string' && response.url ? response.url : current
    Object.defineProperty(wrapped, 'url', { value: finalUrl, enumerable: true })
    return wrapped
  }
}

export async function safeFetchText(
  url: string,
  options: SafeFetchOptions = {},
): Promise<{ ok: boolean; status: number; text: string; contentType: string }> {
  const response = await safeFetch(url, options)
  const text = await response.text()
  return {
    ok: response.ok,
    status: response.status,
    text,
    contentType: (response.headers.get('content-type') || '').toLowerCase(),
  }
}
