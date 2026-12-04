#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import lighthouse from 'lighthouse'

const require = createRequire(import.meta.url)
const { launch } = require('chrome-launcher')

const BASE = process.env.LIGHTHOUSE_BASE_URL || 'http://127.0.0.1:3000'
const pages = ['/', '/jobs', '/features']
const forms = ['mobile', 'desktop']
const outDir = '/opt/cursor/artifacts/lighthouse'
mkdirSync(outDir, { recursive: true })

function score(category) {
  return Math.round((category?.score ?? 0) * 1000) / 10
}

const chrome = await launch({
  chromeFlags: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'],
})

const report = {}
try {
  for (const form of forms) {
    report[form] = {}
    for (const path of pages) {
      const url = `${BASE}${path}`
      const result = await lighthouse(url, {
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
      const scores = {
        performance: score(cats.performance),
        accessibility: score(cats.accessibility),
        bestPractices: score(cats['best-practices']),
        seo: score(cats.seo),
      }
      report[form][path] = scores
      const fileSafe = path === '/' ? 'home' : path.slice(1)
      writeFileSync(`${outDir}/${form}-${fileSafe}.json`, JSON.stringify(result.lhr, null, 2))
      console.log(form, path, JSON.stringify(scores))
    }
  }
} finally {
  await chrome.kill()
}

writeFileSync(`${outDir}/summary.json`, JSON.stringify(report, null, 2))
console.log('SUMMARY', JSON.stringify(report, null, 2))

const tooLow = []
for (const form of forms) {
  for (const [path, scores] of Object.entries(report[form])) {
    for (const [key, value] of Object.entries(scores)) {
      if (value < 90) tooLow.push(`${form} ${path} ${key}=${value}`)
    }
  }
}
if (tooLow.length) {
  console.error('Below 90:\n' + tooLow.join('\n'))
  process.exitCode = 2
}
