/** Per-source health / fallback logging for job gather. */

export type JobSourceName =
  | 'greenhouse'
  | 'lever'
  | 'ashby'
  | 'smartrecruiters'
  | 'workable'
  | 'mycareersfuture'
  | 'remotive'
  | 'himalayas'
  | 'arbeitnow'
  | 'adzuna'
  | 'jobicy'
  | 'jooble'
  | 'tavily'
  | 'brave'
  | 'duckduckgo'
  | 'internshala'
  | 'remoteok'
  | 'devitjobs'
  | 'aijobs'
  | 'aidevjobs'
  | 'reed'
  | 'findwork'
  | 'usajobs'
  | 'careerjet'
  | 'jobs2careers'

export interface SourceHealthEntry {
  source: JobSourceName
  ok: boolean
  hits: number
  ms: number
  error?: string
  role: 'primary' | 'keyed' | 'gap-filler' | 'fallback'
}

export class SourceHealthLog {
  readonly entries: SourceHealthEntry[] = []

  async track<T>(
    source: JobSourceName,
    role: SourceHealthEntry['role'],
    run: () => Promise<T[]>,
  ): Promise<T[]> {
    const started = Date.now()
    try {
      const rows = await run()
      const hits = Array.isArray(rows) ? rows.length : 0
      this.entries.push({
        source,
        ok: true,
        hits,
        ms: Date.now() - started,
        role,
      })
      return rows
    } catch (error) {
      this.entries.push({
        source,
        ok: false,
        hits: 0,
        ms: Date.now() - started,
        error: error instanceof Error ? error.message : String(error),
        role,
      })
      return []
    }
  }

  summary(): Record<string, { ok: boolean; hits: number; ms: number; role: string }> {
    const out: Record<string, { ok: boolean; hits: number; ms: number; role: string }> = {}
    for (const entry of this.entries) {
      const prior = out[entry.source]
      if (!prior) {
        out[entry.source] = {
          ok: entry.ok,
          hits: entry.hits,
          ms: entry.ms,
          role: entry.role,
        }
      } else {
        out[entry.source] = {
          ok: prior.ok || entry.ok,
          hits: prior.hits + entry.hits,
          ms: prior.ms + entry.ms,
          role: prior.role,
        }
      }
    }
    return out
  }

  log(prefix = '[jobs.match] source-health'): void {
    console.info(prefix, this.summary())
  }
}
