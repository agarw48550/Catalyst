import { describe, expect, it } from 'vitest'
import {
  buildCustomVocabulary,
  buildLiveSetup,
  extractSkillKeywords,
  paceToVad,
  toBcp47,
} from '../live-config'

describe('toBcp47', () => {
  it.each([
    ['en', 'en-IN'],
    ['hi', 'hi-IN'],
    ['mr', 'mr-IN'],
    ['or', 'or-IN'],
    ['zh', 'zh-Hans'],
    ['ta', 'ta'],
    ['ms', 'ms'],
    ['es', 'es'],
    ['fr', 'fr'],
    ['ar', 'ar'],
    ['sw', 'sw'],
  ] as const)('maps %s to %s', (language, expected) => {
    expect(toBcp47(language)).toBe(expected)
  })
})

describe('paceToVad', () => {
  it.each([
    ['slow', { silenceDurationMs: 1800, prefixPaddingMs: 300 }],
    ['normal', { silenceDurationMs: 1300, prefixPaddingMs: 300 }],
    ['fast', { silenceDurationMs: 900, prefixPaddingMs: 300 }],
  ] as const)('maps %s pace to its VAD settings', (pace, expected) => {
    expect(paceToVad(pace)).toEqual(expected)
  })
})

describe('buildCustomVocabulary', () => {
  it('returns unique, trimmed, non-empty job terms', () => {
    expect(
      buildCustomVocabulary('  Software Engineer ', ' Acme ', [
        ' TypeScript ',
        '',
        'Acme',
        '   ',
        'TypeScript',
        'React',
      ]),
    ).toEqual(['Software Engineer', 'Acme', 'TypeScript', 'React'])
  })
})

describe('extractSkillKeywords', () => {
  it('extracts distinct skills from resume and job description text', () => {
    expect(
      extractSkillKeywords(
        'Built React applications with TypeScript and Node.js. Used PostgreSQL daily.',
        'Seeking strong TypeScript, AWS, and REST API experience.',
      ),
    ).toEqual(['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'AWS', 'REST API'])
  })
})

describe('buildLiveSetup', () => {
  it.each([
    ['en', 'en-IN'],
    ['or', 'or-IN'],
  ] as const)('configures normal VAD and %s speech recognition', (language, languageCode) => {
    const setup = buildLiveSetup({
      model: 'gemini-live',
      systemInstruction: 'Interview instructions',
      language,
      pace: 'normal',
      jobTitle: 'Software Engineer',
      company: 'Acme',
      skills: ['TypeScript', 'React'],
      tools: [{ functionDeclarations: [] }],
    })

    expect(setup.realtimeInputConfig.automaticActivityDetection).toEqual({
      silenceDurationMs: 1300,
      prefixPaddingMs: 300,
    })
    expect(setup.generationConfig.speechConfig.languageCode).toBe(languageCode)
    expect(setup.generationConfig.speechConfig).not.toHaveProperty('language_code')
    expect(setup.inputAudioTranscription.customVocabulary).toEqual([
      'Software Engineer',
      'Acme',
      'TypeScript',
      'React',
    ])
  })
})
