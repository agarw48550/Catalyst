#!/usr/bin/env node
/**
 * Dev-only live keyless job gather for Singapore + Bengaluru.
 * Strips optional API keys so only free sources run, then prints
 * final candidate counts per source and raw sourceHealth.
 *
 * Usage: node --import tsx scripts/live-keyless-search.mjs
 */
import { pathToFileURL } from 'node:url'
import path from 'node:path'

for (const key of [
  'ADZUNA_APP_ID',
  'ADZUNA_API_KEY',
  'JOOBLE_API_KEY',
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

// Quiet noisy aggregate logs
const mute = () => undefined
console.info = mute
console.warn = mute

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const aggregateUrl = pathToFileURL(path.join(root, 'lib/jobs/aggregate.ts')).href
const pollUrl = pathToFileURL(path.join(root, 'lib/jobs/poll.ts')).href

const { gatherJobCandidatesDetailed } = await import(aggregateUrl)
const { jobPollSchema } = await import(pollUrl)

const locations = process.argv.slice(2)
const targets = locations.length > 0 ? locations : ['Singapore', 'Bengaluru']

for (const location of targets) {
  httpErrors.length = 0
  const poll = jobPollSchema.parse({
    kind: 'internship',
    field: 'software engineer',
    location,
    workplace: 'any',
  })
  const started = Date.now()
  const result = await gatherJobCandidatesDetailed(poll, { skipTavily: true })
  const elapsedMs = Date.now() - started
  const finalCounts = {}
  for (const candidate of result.candidates) {
    const source = candidate.source || 'unknown'
    finalCounts[source] = (finalCounts[source] || 0) + 1
  }

  console.log(`\n=== ${location} (${elapsedMs}ms) ===`)
  console.log(`total_candidates: ${result.candidates.length}`)
  console.log('final_by_source:', JSON.stringify(finalCounts, null, 2))
  console.log('source_health:')
  console.table(result.sourceHealth)
  if (httpErrors.length) {
    console.log('http_errors:', [...new Set(httpErrors)])
  }
}
