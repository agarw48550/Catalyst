/** PostgREST / Postgres missing-column errors when the DB schema lags the app. */
export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === 'PGRST204' || error.code === '42703') return true
  return /could not find the '[^']+' column/i.test(error.message || '') ||
    /column .* does not exist/i.test(error.message || '')
}

export function missingColumnName(error: { message?: string } | null | undefined): string | null {
  const message = error?.message || ''
  const quoted = message.match(/could not find the '([^']+)' column/i)
  if (quoted?.[1]) return quoted[1]
  const pg = message.match(/column "([^"]+)"/i)
  return pg?.[1] || null
}
