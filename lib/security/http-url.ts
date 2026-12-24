import { z } from 'zod'

/** Accept only absolute http(s) URLs — reject javascript:, data:, file:, etc. */
export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(isHttpUrl, { message: 'URL must start with http:// or https://' })

export const optionalHttpUrlSchema = httpUrlSchema.optional().nullable()

/** Safe href for rendering: http(s) only, else null (skip javascript:/data:). */
export function safeHttpHref(value: string | null | undefined): string | null {
  if (!value || typeof value !== 'string') return null
  const trimmed = value.trim()
  return isHttpUrl(trimmed) ? trimmed : null
}
