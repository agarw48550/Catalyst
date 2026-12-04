import { describe, expect, it } from 'vitest'
import { buildCustomVocabulary, paceToVad, toBcp47 } from '../live-config'

describe('toBcp47', () => {
  it.each([
    ['en', 'en-IN'],
    ['hi', 'hi-IN'],
    ['mr', 'mr-IN'],
    ['or', 'or-IN'],
  ] as const)('maps %s to %s', (language, expected) => {
    expect(toBcp47(language)).toBe(expected)
  })
})

describe('paceToVad', () => {
  it.each([
    ['slow', { silenceDurationMs: 1400, prefixPaddingMs: 300 }],
    ['normal', { silenceDurationMs: 1000, prefixPaddingMs: 300 }],
    ['fast', { silenceDurationMs: 700, prefixPaddingMs: 300 }],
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
