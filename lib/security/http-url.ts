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
