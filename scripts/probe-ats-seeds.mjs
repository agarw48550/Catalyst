#!/usr/bin/env node
/**
 * 404-check every ATS_BOARD_SEEDS slug and report India-tagged posting counts.
 * Usage: npm run jobs:probe-ats
 */
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const { ATS_BOARD_SEEDS } = await import(
  pathToFileURL(path.join(root, 'lib/jobs/ats-boards.ts')).href
)

const INDIA =
  /\b(?:india|bharat|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|coimbatore|mysuru|mysore|sikar|mohali|karnataka|maharashtra|tamil|telangana|remote\s*[-–—]?\s*india)\b/i

function boardUrl(provider, slug) {
  if (provider === 'greenhouse') {
    return `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=false`
  }
  if (provider === 'lever') {
    return `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`
  }
  if (provider === 'ashby') {
    return `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`
  }
  if (provider === 'smartrecruiters') {
    return `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=100`
  }
  return null
}

function jobsFromPayload(provider, payload) {
  if (provider === 'greenhouse') return Array.isArray(payload.jobs) ? payload.jobs : []
  if (provider === 'lever') return Array.isArray(payload) ? payload : []
  if (provider === 'ashby') return Array.isArray(payload.jobs) ? payload.jobs : []
  if (provider === 'smartrecruiters') return Array.isArray(payload.content) ? payload.content : []
  return []
}

function locationOf(provider, job) {
  if (provider === 'greenhouse') return String(job.location?.name || '')
  if (provider === 'lever') return String(job.categories?.location || '')
  if (provider === 'ashby') return String(job.location || job.locationName || '')
  if (provider === 'smartrecruiters') {
    const loc = job.location || {}
    if (String(loc.country || '').toLowerCase() === 'in') {
      return loc.fullLocation || [loc.city, loc.region, 'India'].filter(Boolean).join(', ')
    }
    return String(loc.fullLocation || [loc.city, loc.region, loc.country].filter(Boolean).join(', '))
  }
  return ''
}

const rows = []
for (const seed of ATS_BOARD_SEEDS) {
  const url = boardUrl(seed.provider, seed.slug)
  if (!url) {
    rows.push({ ...seed, status: 'unsupported', total: 0, india: 0 })
    continue
  }
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'CatalystAtsProbe/1.0' },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      rows.push({
        provider: seed.provider,
        slug: seed.slug,
        company: seed.company,
        status: response.status,
        total: 0,
        india: 0,
        cities: seed.cities || [],
      })
      continue
    }
    const payload = await response.json()
    const jobs = jobsFromPayload(seed.provider, payload)
    const india = jobs.filter((job) => INDIA.test(locationOf(seed.provider, job))).length
    rows.push({
      provider: seed.provider,
      slug: seed.slug,
      company: seed.company,
      status: 200,
      total: jobs.length,
      india,
      cities: seed.cities || [],
    })
  } catch (error) {
    rows.push({
      provider: seed.provider,
      slug: seed.slug,
      company: seed.company,
      status: `err:${error instanceof Error ? error.message : String(error)}`,
      total: 0,
      india: 0,
      cities: seed.cities || [],
    })
  }
}

const live = rows.filter((row) => row.status === 200)
const dead = rows.filter((row) => row.status !== 200)
const indiaOrgs = live.filter((row) => row.india > 0 || (row.cities || []).length > 0)
const indiaPositive = live.filter((row) => row.india > 0)

console.log('=== ATS seed probe ===')
console.log(`seeds: ${rows.length}`)
console.log(`live (HTTP 200): ${live.length}`)
console.log(`dead / error: ${dead.length}`)
console.log(`India-positive postings: ${indiaPositive.length}`)
console.log(`India-tagged seeds (cities or India jobs): ${indiaOrgs.length}`)
console.log('\nIndia-positive boards:')
indiaPositive
  .sort((a, b) => b.india - a.india)
  .forEach((row) => {
    console.log(
      `  ${row.provider}/${row.slug}: india=${row.india}/${row.total} cities=${(row.cities || []).join('|') || '-'}`
    )
  })
if (dead.length) {
  console.log('\nDead / error boards:')
  dead.forEach((row) => console.log(`  ${row.provider}/${row.slug}: ${row.status}`))
}

const summary = {
  seeds: rows.length,
  live: live.length,
  dead: dead.length,
  indiaPositive: indiaPositive.length,
  indiaTagged: indiaOrgs.length,
}
console.log('\nsummary:', JSON.stringify(summary))
if (indiaPositive.length < 40) {
  console.error(
    `\nWARNING: only ${indiaPositive.length} boards currently show India-tagged postings (target 40+).`
  )
  process.exitCode = 1
}
