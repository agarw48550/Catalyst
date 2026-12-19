import type { ResumeOutputLanguage } from '@/lib/validations'
import { toLiveBcp47 } from '@/lib/i18n/languages'

export type InterviewPace = 'slow' | 'normal' | 'fast'

const BCP_47_LANGUAGE_CODES: Record<ResumeOutputLanguage, string> = {
  en: toLiveBcp47('en'),
  hi: toLiveBcp47('hi'),
  mr: toLiveBcp47('mr'),
  or: toLiveBcp47('or'),
  zh: toLiveBcp47('zh'),
  ta: toLiveBcp47('ta'),
  ms: toLiveBcp47('ms'),
  es: toLiveBcp47('es'),
  fr: toLiveBcp47('fr'),
  ar: toLiveBcp47('ar'),
  sw: toLiveBcp47('sw'),
}

// Longer end-of-turn windows so mid-sentence pauses do not advance the interview.
const SILENCE_DURATION_BY_PACE: Record<InterviewPace, number> = {
  slow: 1800,
  normal: 1300,
  fast: 900,
}

const SKILL_KEYWORDS: Array<[label: string, pattern: RegExp]> = [
  ['TypeScript', /\btypescript\b/i],
  ['JavaScript', /\bjavascript\b/i],
  ['React', /\breact(?:\.js|js)?\b/i],
  ['Next.js', /\bnext(?:\.js|js)\b/i],
  ['Node.js', /\bnode(?:\.js|js)\b/i],
  ['Python', /\bpython\b/i],
  ['Java', /\bjava\b/i],
  ['C++', /\bc\+\+/i],
  ['C#', /\bc#\b/i],
  ['Go', /\bgo(?:lang)?\b/i],
  ['Ruby', /\bruby\b/i],
  ['Swift', /\bswift\b/i],
  ['Kotlin', /\bkotlin\b/i],
  ['SQL', /\bsql\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['MySQL', /\bmysql\b/i],
  ['MongoDB', /\bmongodb\b/i],
  ['Redis', /\bredis\b/i],
  ['AWS', /\baws\b|amazon web services/i],
  ['Azure', /\bazure\b/i],
  ['Google Cloud', /\bgoogle cloud\b|\bgcp\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
  ['GraphQL', /\bgraphql\b/i],
  ['REST API', /\brest(?:ful)?\s+api(?:s)?\b/i],
  ['Git', /\bgit\b/i],
  ['Machine Learning', /\bmachine learning\b/i],
  ['Data Analysis', /\bdata analys(?:is|t|ytics)\b/i],
  ['Product Management', /\bproduct management\b/i],
  ['Project Management', /\bproject management\b/i],
]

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

export function extractSkillKeywords(resumeText: string, jobDescription: string): string[] {
  const source = `${resumeText || ''}\n${jobDescription || ''}`
  return SKILL_KEYWORDS
    .filter(([, pattern]) => pattern.test(source))
    .map(([label]) => label)
    .slice(0, 20)
}

export function buildLiveSetup(params: {
  model: string
  systemInstruction: string
  language: ResumeOutputLanguage
  pace: InterviewPace
  jobTitle: string
  company: string
  skills: string[]
  tools: unknown
}) {
  const {
    model,
    systemInstruction,
    language,
    pace,
    jobTitle,
    company,
    skills,
    tools,
  } = params

  return {
    model: model.startsWith('models/') ? model : `models/${model}`,
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        languageCode: toBcp47(language),
        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
      },
    },
    realtimeInputConfig: {
      automaticActivityDetection: paceToVad(pace),
    },
    systemInstruction: { parts: [{ text: systemInstruction }] },
    tools,
    inputAudioTranscription: {
      customVocabulary: buildCustomVocabulary(jobTitle, company, skills),
    },
    outputAudioTranscription: {},
  }
}
