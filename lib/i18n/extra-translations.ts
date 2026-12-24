import type { Language } from './languages'

/**
 * Non-English locales shipped as JSON and loaded on demand so the signed-out
 * marketing bundle only pays for English until the user picks another language.
 */
export const EXTRA_LANGUAGES = ['hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw'] as const

export type ExtraLanguage = (typeof EXTRA_LANGUAGES)[number]

export function isExtraLanguage(lang: Language): lang is ExtraLanguage {
  return (EXTRA_LANGUAGES as readonly string[]).includes(lang)
}

export async function loadExtraLocale(lang: ExtraLanguage): Promise<Record<string, string>> {
  switch (lang) {
    case 'hi':
      return (await import('./extra/hi.json')).default as Record<string, string>
    case 'mr':
      return (await import('./extra/mr.json')).default as Record<string, string>
    case 'or':
      return (await import('./extra/or.json')).default as Record<string, string>
    case 'zh':
      return (await import('./extra/zh.json')).default as Record<string, string>
    case 'ta':
      return (await import('./extra/ta.json')).default as Record<string, string>
    case 'ms':
      return (await import('./extra/ms.json')).default as Record<string, string>
    case 'es':
      return (await import('./extra/es.json')).default as Record<string, string>
    case 'fr':
      return (await import('./extra/fr.json')).default as Record<string, string>
    case 'ar':
      return (await import('./extra/ar.json')).default as Record<string, string>
    case 'sw':
      return (await import('./extra/sw.json')).default as Record<string, string>
    default: {
      const _exhaustive: never = lang
      return _exhaustive
    }
  }
}

/** Sync merge for tests / tooling — not imported by the client LanguageProvider. */
export async function loadAllExtraTranslations(): Promise<
  Record<ExtraLanguage, Record<string, string>>
> {
  const entries = await Promise.all(
    EXTRA_LANGUAGES.map(async (lang) => [lang, await loadExtraLocale(lang)] as const)
  )
  return Object.fromEntries(entries) as Record<ExtraLanguage, Record<string, string>>
}
