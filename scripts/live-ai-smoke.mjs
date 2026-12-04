#!/usr/bin/env node
/**
 * Live AI smoke checks. Reads GEMINI_API_KEY / OPENROUTER_API_KEY from env.
 * Never prints key values. Safe to run in CI when keys are present.
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

function present(name) {
  const value = process.env[name]
  return Boolean(value && String(value).trim())
}

const report = {
  geminiKey: present('GEMINI_API_KEY'),
  openRouterKey: present('OPENROUTER_API_KEY'),
  checks: {},
}

if (!report.geminiKey && !report.openRouterKey) {
  console.log(JSON.stringify({ ...report, skipped: 'No AI keys in environment' }, null, 2))
  process.exit(2)
}

// Dynamic import of compiled TS is awkward; call HTTP APIs against local server instead.
const BASE = process.env.LIVE_SMOKE_BASE_URL || 'http://127.0.0.1:3000'

async function checkAdvice() {
  const res = await fetch(`${BASE}/api/jobs/advice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language: 'en',
      resumeText:
        'Product designer with React, Figma, and TypeScript experience in Bengaluru. Built resume tooling for India job seekers.',
      preferences: {
        query: 'product designer',
        location: 'Bengaluru',
        workplace: 'remote',
        jobType: 'full_time',
        experience: 'mid',
        salaryMin: null,
        salaryMax: null,
        postedWithin: 'any',
        page: 1,
      },
      job: {
        title: 'Product Designer',
        company: 'Paperfold',
        location: 'Remote · India',
        description: 'Design resume and interview flows with React and Figma. Collaborate with engineers on ATS-friendly exports.',
        salary: '₹18L – ₹28L',
      },
    }),
  })
  const body = await res.json().catch(() => ({}))
  return {
    status: res.status,
    ok: res.ok && typeof body.advice === 'string' && body.advice.length > 40,
    hasAdvice: typeof body.advice === 'string',
    adviceChars: typeof body.advice === 'string' ? body.advice.length : 0,
    error: body.error || null,
  }
}

async function checkAdviceLanguages() {
  const langs = ['en', 'hi', 'mr', 'or']
  const results = {}
  for (const language of langs) {
    const res = await fetch(`${BASE}/api/jobs/advice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language,
        resumeText: 'Frontend engineer with React and TypeScript.',
        preferences: { query: 'frontend', workplace: 'remote', page: 1 },
        job: {
          title: 'Frontend Engineer',
          company: 'Acme',
          location: 'Remote',
          description: 'Build accessible React apps with TypeScript.',
          salary: null,
        },
      }),
    })
    const body = await res.json().catch(() => ({}))
    results[language] = {
      status: res.status,
      ok: res.ok && typeof body.advice === 'string' && body.advice.length > 20,
      adviceChars: typeof body.advice === 'string' ? body.advice.length : 0,
    }
  }
  return results
}

async function checkFallbackChainUnit() {
  // Import via spawning vitest-focused test already covers mocked fallback.
  // Here we only confirm OpenRouter path is reachable if Gemini fails by probing OpenRouter models list.
  if (!present('OPENROUTER_API_KEY')) return { skipped: true }
  const res = await fetch('https://openrouter.ai/api/v1/models', {
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
  })
  return { status: res.status, ok: res.ok }
}

async function checkLiveConfigShape() {
  // Headless cannot open a real mic session; validate live setup payload construction via node.
  const { buildLiveSetup } = await import('../lib/interview/live-config.ts').catch(() => ({ buildLiveSetup: null }))
  if (!buildLiveSetup) {
    return { skipped: true, reason: 'TS module not importable from node without loader' }
  }
  const setup = buildLiveSetup({
    model: 'gemini-2.5-flash-native-audio-preview-09-2025',
    systemInstruction: 'Interview',
    language: 'or',
    pace: 'slow',
    jobTitle: 'Designer',
    company: 'Catalyst',
    skills: ['Figma'],
    tools: [],
  })
  return {
    ok: true,
    languageCode: setup.generationConfig.speechConfig.languageCode,
    silenceDurationMs: setup.realtimeInputConfig.automaticActivityDetection.silenceDurationMs,
  }
}

report.checks.advice = await checkAdvice()
report.checks.adviceLanguages = await checkAdviceLanguages()
report.checks.openRouterReachable = await checkFallbackChainUnit()
report.checks.liveConfig = await checkLiveConfigShape()

console.log(JSON.stringify(report, null, 2))
const failed =
  (report.checks.advice && !report.checks.advice.ok) ||
  (report.checks.adviceLanguages && Object.values(report.checks.adviceLanguages).some((r) => !r.ok))
process.exit(failed ? 1 : 0)
