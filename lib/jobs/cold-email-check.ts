import { generateWithFallback } from '@/lib/ai/gemini'
import { COLD_EMAIL_CHECKLIST, wordCount, type ColdEmailSuggestion } from './cold-email'

function cleanJson(text: string): string {
  let cleaned = text.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
  }
  const first = cleaned.indexOf('{')
  const last = cleaned.lastIndexOf('}')
  if (first !== -1 && last > first) cleaned = cleaned.slice(first, last + 1)
  return cleaned
}

/** Deterministic checklist gaps so the student always gets something useful offline. */
export function heuristicColdEmailSuggestions(input: {
  subject: string
  body: string
  resumeAttached: boolean
  company: string
}): ColdEmailSuggestion[] {
  const suggestions: ColdEmailSuggestion[] = []
  const text = `${input.subject}\n${input.body}`
  const words = wordCount(input.body)

  if (!input.subject.trim() || input.subject.trim().split(/\s+/).length < 3) {
    suggestions.push({
      id: 'subject-specific',
      checklistItem: 'subject',
      severity: 'warn',
      message: 'Make the subject specific — name the company and the ask (e.g. work attachment).',
      field: 'subject',
      replacement: `Work attachment enquiry — ${input.company}`.slice(0, 120),
    })
  }

  if (!/\b(i am|i'm|year|grade|secondary|jc|ib|school|student|age|\d{1,2})\b/i.test(text)) {
    suggestions.push({
      id: 'who-you-are',
      checklistItem: 'who',
      severity: 'warn',
      message: 'Say who you are in one line: age, school, and year/level.',
      field: null,
      replacement: null,
    })
  }

  if (!new RegExp(input.company.split(/\s+/)[0] || 'company', 'i').test(input.body) && input.company) {
    suggestions.push({
      id: 'why-company',
      checklistItem: 'why',
      severity: 'warn',
      message: `Mention why ${input.company} specifically interests you.`,
      field: null,
      replacement: null,
    })
  }

  if (!/\b(week|shadow|attachment|internship|june|nov|dec|holiday|unpaid)\b/i.test(text)) {
    suggestions.push({
      id: 'clear-ask',
      checklistItem: 'ask',
      severity: 'warn',
      message: 'State what you are asking for: dates, length, and that unpaid shadowing is fine.',
      field: null,
      replacement: null,
    })
  }

  if (words > 160) {
    suggestions.push({
      id: 'too-long',
      checklistItem: 'close',
      severity: 'error',
      message: `The body is about ${words} words. Aim for under 150.`,
      field: null,
      replacement: null,
    })
  } else if (words > 0 && words < 40) {
    suggestions.push({
      id: 'too-short',
      checklistItem: 'bring',
      severity: 'info',
      message: 'Add one sentence on what you bring (a skill or project) without exaggerating.',
      field: null,
      replacement: null,
    })
  }

  if (!input.resumeAttached) {
    suggestions.push({
      id: 'resume-missing',
      checklistItem: 'resume',
      severity: 'info',
      message: 'Attach or link your resume before you send.',
      field: null,
      replacement: null,
    })
  }

  if (!/\b(thank|thanks|grateful|appreciate|look forward|available)\b/i.test(input.body)) {
    suggestions.push({
      id: 'polite-close',
      checklistItem: 'close',
      severity: 'info',
      message: 'Close politely with your availability and a thank-you.',
      field: null,
      replacement: null,
    })
  }

  return suggestions
}

export async function reviewColdEmail(input: {
  subject: string
  body: string
  company: string
  interests?: string | null
  resumeAttached: boolean
  age?: number | null
}): Promise<ColdEmailSuggestion[]> {
  const baseline = heuristicColdEmailSuggestions(input)
  const checklist = COLD_EMAIL_CHECKLIST.map(
    (item) => `- ${item.id}: ${item.title} — ${item.detail}`
  ).join('\n')

  try {
    const prompt = `You review a secondary-school student's cold email. Do NOT rewrite the whole email. Suggest small, optional fixes the student can accept or reject.

STUDENT AGE: ${input.age ?? 'unknown'}
COMPANY: ${input.company}
INTERESTS: ${input.interests || 'n/a'}
RESUME ATTACHED: ${input.resumeAttached ? 'yes' : 'no'}

CHECKLIST:
${checklist}

SUBJECT:
${input.subject}

BODY:
${input.body}

Return ONLY JSON:
{
  "suggestions": [
    {
      "id": "short-id",
      "checklistItem": "subject|who|why|ask|bring|close|resume",
      "severity": "info|warn|error",
      "message": "one short sentence",
      "field": "subject|body|null",
      "replacement": "optional short replacement for that field only, or null"
    }
  ]
}

Rules:
- Max 6 suggestions.
- Never invent achievements.
- Tone must stay student-appropriate and polite.
- Prefer pointing at missing checklist items over stylistic rewrites.
- If length is over ~150 words, flag it.`

    const result = await generateWithFallback({ prompt, maxTokens: 1200, temperature: 0.2 })
    const parsed = JSON.parse(cleanJson(result.text)) as {
      suggestions?: Array<Partial<ColdEmailSuggestion>>
    }
    const fromAi: ColdEmailSuggestion[] = []
    for (const raw of parsed.suggestions || []) {
      const id = String(raw.id || '').trim().slice(0, 40)
      const message = String(raw.message || '').trim().slice(0, 240)
      if (!id || !message) continue
      fromAi.push({
        id,
        checklistItem: String(raw.checklistItem || 'close').slice(0, 40),
        severity: raw.severity === 'error' || raw.severity === 'warn' ? raw.severity : 'info',
        message,
        field: raw.field === 'subject' || raw.field === 'body' ? raw.field : null,
        replacement: raw.replacement ? String(raw.replacement).slice(0, 2000) : null,
      })
    }
    if (fromAi.length === 0) return baseline
    // Merge: AI first, then heuristics not already covered by checklist item.
    const seen = new Set(fromAi.map((s) => s.checklistItem))
    for (const tip of baseline) {
      if (!seen.has(tip.checklistItem)) fromAi.push(tip)
    }
    return fromAi.slice(0, 8)
  } catch {
    return baseline
  }
}
