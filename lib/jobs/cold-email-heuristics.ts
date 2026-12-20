import { wordCount, type ColdEmailSuggestion } from './cold-email'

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
