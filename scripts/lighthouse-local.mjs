#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import lighthouse from 'lighthouse'

const require = createRequire(import.meta.url)
const { launch } = require('chrome-launcher')

const BASE = process.env.LIGHTHOUSE_BASE_URL || 'http://127.0.0.1:3000'
const RUNS = Number(process.env.LIGHTHOUSE_RUNS || 3)
const pages = ['/', '/jobs', '/features']
const forms = ['mobile', 'desktop']
const outDir = '/opt/cursor/artifacts/lighthouse'
mkdirSync(outDir, { recursive: true })

function score(category) {
  return Math.round((category?.score ?? 0) * 1000) / 10
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
}

async function auditOnce(chrome, form, path) {
  const result = await lighthouse(`${BASE}${path}`, {
    port: chrome.port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    formFactor: form,
    screenEmulation:
      form === 'mobile'
        ? { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false }
        : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
    throttlingMethod: 'simulate',
  })
  const cats = result.lhr.categories
  return {
    performance: score(cats.performance),
    accessibility: score(cats.accessibility),
    bestPractices: score(cats['best-practices']),
    seo: score(cats.seo),
    lhr: result.lhr,
  }
}

const chrome = await launch({
  chromeFlags: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'],
})

const report = { runs: RUNS, medians: {}, samples: {} }
try {
  for (const form of forms) {
    report.medians[form] = {}
    report.samples[form] = {}
    for (const path of pages) {
      const samples = []
      let lastLhr = null
      for (let i = 0; i < RUNS; i++) {
        const result = await auditOnce(chrome, form, path)
        samples.push({
          performance: result.performance,
          accessibility: result.accessibility,
          bestPractices: result.bestPractices,
          seo: result.seo,
        })
        lastLhr = result.lhr
        console.log(form, path, `run${i + 1}`, JSON.stringify(samples[i]))
      }
      const med = {
        performance: median(samples.map((s) => s.performance)),
        accessibility: median(samples.map((s) => s.accessibility)),
        bestPractices: median(samples.map((s) => s.bestPractices)),
        seo: median(samples.map((s) => s.seo)),
      }
      report.medians[form][path] = med
      report.samples[form][path] = samples
      const fileSafe = path === '/' ? 'home' : path.slice(1)
      writeFileSync(`${outDir}/${form}-${fileSafe}.json`, JSON.stringify(lastLhr, null, 2))
      console.log(form, path, 'median', JSON.stringify(med))
    }
  }
} finally {
  await chrome.kill()
}

writeFileSync(`${outDir}/summary.json`, JSON.stringify(report, null, 2))
console.log('MEDIAN_SUMMARY', JSON.stringify(report.medians, null, 2))

const tooLow = []
for (const form of forms) {
  for (const [path, scores] of Object.entries(report.medians[form])) {
    for (const [key, value] of Object.entries(scores)) {
      if (value < 90) tooLow.push(`${form} ${path} ${key}=${value}`)
    }
  }
}
if (tooLow.length) {
  console.error('Below 90 (medians):\n' + tooLow.join('\n'))
  process.exitCode = 2
}
