import type { ResumeOutputLanguage } from '@/lib/validations'

export type InterviewPace = 'slow' | 'normal' | 'fast'

const BCP_47_LANGUAGE_CODES: Record<ResumeOutputLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  or: 'or-IN',
}

const SILENCE_DURATION_BY_PACE: Record<InterviewPace, number> = {
  slow: 1400,
  normal: 1000,
  fast: 700,
}

export function toBcp47(language: ResumeOutputLanguage): string {
  return BCP_47_LANGUAGE_CODES[language]
}

export function paceToVad(pace: InterviewPace): {
  silenceDurationMs: number
  prefixPaddingMs: number
} {
  return {
    silenceDurationMs: SILENCE_DURATION_BY_PACE[pace],
    prefixPaddingMs: 300,
  }
}

export function buildCustomVocabulary(
  jobTitle: string,
  company: string,
  skills: string[],
): string[] {
  return [...new Set([jobTitle, company, ...skills].map((term) => term.trim()).filter(Boolean))]
}
