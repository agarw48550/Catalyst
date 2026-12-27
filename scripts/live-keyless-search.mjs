#!/usr/bin/env node
/**
 * Dev-only live keyless job gather for Singapore + India places.
 * Strips optional API keys so only free sources run, then prints
 * final candidate counts per source, location tiers, overlap, and top 10.
 *
 * Usage:
 *   npm run jobs:live-keyless
 *   npm run jobs:live-keyless -- Singapore Bengaluru Coimbatore "Hosahalli, Karnataka"
 *   JOBS_LIVE_KIND=internship npm run jobs:live-keyless -- Bengaluru
 */
import { pathToFileURL } from 'node:url'
import path from 'node:path'

for (const key of [
  'ADZUNA_APP_ID',
  'ADZUNA_API_KEY',
  'JOOBLE_API_KEY',
  'REED_API_KEY',
  'FINDWORK_API_KEY',
  'USAJOBS_API_KEY',
  'USAJOBS_USER_AGENT',
  'CAREERJET_API_KEY',
  'JOBS2CAREERS_ID',
  'JOBS2CAREERS_PASS',
  'TAVILY_API_KEY',
  'BRAVE_SEARCH_API_KEY',
]) {
  delete process.env[key]
}

const httpErrors = []
const realFetch = globalThis.fetch.bind(globalThis)
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  const response = await realFetch(input, init)
  if (!response.ok) {
    httpErrors.push(`${response.status} ${url.host}${url.pathname}`)
  }
  return response
}

const mute = () => undefined
console.info = mute
console.warn = mute

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const aggregateUrl = pathToFileURL(path.join(root, 'lib/jobs/aggregate.ts')).href
const pollUrl = pathToFileURL(path.join(root, 'lib/jobs/poll.ts')).href

const { gatherJobCandidatesDetailed } = await import(aggregateUrl)
const { jobPollSchema } = await import(pollUrl)

const locations = process.argv.slice(2)
const targets =
  locations.length > 0
    ? locations
    : ['Singapore', 'Bengaluru', 'Coimbatore', 'Hosahalli, Karnataka']

const kind = process.env.JOBS_LIVE_KIND === 'internship' ? 'internship' : 'job'
const resultsByLocation = []

for (const location of targets) {
  httpErrors.length = 0
  const poll = jobPollSchema.parse({
    kind,
    field: 'software engineer',
    location,
    workplace: 'any',
    experience: kind === 'internship' ? 'entry' : 'any',
  })
  const started = Date.now()
  const result = await gatherJobCandidatesDetailed(poll, { skipTavily: true })
  const elapsedMs = Date.now() - started
  const finalCounts = {}
  for (const candidate of result.candidates) {
    const source = candidate.source || 'unknown'
    finalCounts[source] = (finalCounts[source] || 0) + 1
  }

  const urls = result.candidates.map((c) => c.url).filter(Boolean)
  resultsByLocation.push({ location, urls, result })

  const top10 = result.candidates.slice(0, 10).map((c) => ({
    company: c.company,
    title: c.title,
    location: c.location,
    tier: c.locationTier || null,
    source: c.source,
    url: c.url,
  }))

  console.log(`\n=== ${location} kind=${kind} (${elapsedMs}ms) ===`)
  console.log(`total_candidates: ${result.candidates.length}`)
  console.log(`widen: ${result.location?.widenNote || 'none'}`)
  console.log(`label: ${result.location?.label || location}`)
  console.log(`kind_note: ${result.kindNote || 'none'}`)
  console.log('tier_counts:', JSON.stringify(result.tierCounts || {}, null, 2))
  console.log('final_by_source:', JSON.stringify(finalCounts, null, 2))
  console.log('source_health:')
  console.table(result.sourceHealth)
  console.log('top10:', JSON.stringify(top10, null, 2))
  if (httpErrors.length) {
    console.log('http_errors:', [...new Set(httpErrors)].slice(0, 12))
  }
}

console.log('\n=== Overlap (URL intersection) ===')
for (let i = 0; i < resultsByLocation.length; i++) {
  for (let j = i + 1; j < resultsByLocation.length; j++) {
    const a = resultsByLocation[i]
    const b = resultsByLocation[j]
    const setB = new Set(b.urls)
    const overlap = a.urls.filter((url) => setB.has(url)).length
    console.log(
      `${a.location} ∩ ${b.location}: ${overlap} / ${a.urls.length} vs ${b.urls.length}`
    )
  }
}
