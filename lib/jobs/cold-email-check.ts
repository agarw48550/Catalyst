import { generateWithFallback } from '@/lib/ai/gemini'
import { COLD_EMAIL_CHECKLIST, type ColdEmailSuggestion } from './cold-email'
import { heuristicColdEmailSuggestions } from './cold-email-heuristics'

export { heuristicColdEmailSuggestions }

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

    const result = await generateWithFallback({
      prompt,
      maxTokens: 1200,
      temperature: 0.2,
      expectJson: true,
    })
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
