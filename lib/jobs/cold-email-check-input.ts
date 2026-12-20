import { z } from 'zod'

const nullableString = (max: number) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => (typeof value === 'string' ? value.trim() : ''))
    .pipe(z.string().max(max))

export const coldEmailCheckBodySchema = z.object({
  company: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      const trimmed = typeof value === 'string' ? value.trim() : ''
      return trimmed || 'New draft'
    })
    .pipe(z.string().min(1).max(120)),
  subject: nullableString(200),
  body: nullableString(8000),
  interests: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (typeof value !== 'string') return undefined
      const trimmed = value.trim()
      return trimmed ? trimmed.slice(0, 240) : undefined
    }),
  resumeAttached: z
    .union([z.boolean(), z.null(), z.undefined()])
    .transform((value) => Boolean(value)),
})

export type ColdEmailCheckBody = z.infer<typeof coldEmailCheckBodySchema>

export function parseColdEmailCheckBody(raw: unknown) {
  return coldEmailCheckBodySchema.safeParse(raw)
}
