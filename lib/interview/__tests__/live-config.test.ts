import { describe, expect, it } from 'vitest'
import {
  buildCustomVocabulary,
  buildLiveSetup,
  extractSkillKeywords,
  INTERVIEW_VOICE_POOL,
  paceToVad,
  pickInterviewVoice,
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
      voiceName: 'Charon',
    })

    expect(setup.realtimeInputConfig.automaticActivityDetection).toEqual({
      silenceDurationMs: 1300,
      prefixPaddingMs: 300,
    })
    expect(setup.generationConfig.speechConfig.languageCode).toBe(languageCode)
    expect(setup.generationConfig.speechConfig).not.toHaveProperty('language_code')
    expect(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe(
      'Charon'
    )
    expect(setup.inputAudioTranscription.customVocabulary).toEqual([
      'Software Engineer',
      'Acme',
      'TypeScript',
      'React',
    ])
  })
})

describe('pickInterviewVoice', () => {
  it('picks randomly across the interviewer voice pool', () => {
    expect(INTERVIEW_VOICE_POOL.length).toBeGreaterThanOrEqual(6)
    const seen = new Set<string>()
    for (let i = 0; i < INTERVIEW_VOICE_POOL.length; i += 1) {
      seen.add(pickInterviewVoice('en', () => (i + 0.01) / INTERVIEW_VOICE_POOL.length))
    }
    expect(seen.size).toBe(INTERVIEW_VOICE_POOL.length)
    for (const voice of seen) {
      expect(INTERVIEW_VOICE_POOL).toContain(voice)
    }
  })

  it('is stable within a session when the same pick is reused', () => {
    const sessionVoice = pickInterviewVoice('hi', () => 0.42)
    expect(sessionVoice).toBe(pickInterviewVoice('hi', () => 0.42))
    const setupA = buildLiveSetup({
      model: 'gemini-live',
      systemInstruction: 'x',
      language: 'en',
      pace: 'normal',
      jobTitle: 'Intern',
      company: 'Acme',
      skills: [],
      tools: [],
      voiceName: sessionVoice,
    })
    const setupB = buildLiveSetup({
      model: 'gemini-live',
      systemInstruction: 'x',
      language: 'en',
      pace: 'normal',
      jobTitle: 'Intern',
      company: 'Acme',
      skills: [],
      tools: [],
      voiceName: sessionVoice,
    })
    expect(setupA.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe(
      sessionVoice
    )
    expect(setupB.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe(
      sessionVoice
    )
  })
})
