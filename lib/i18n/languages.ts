export const LANGUAGES = ['en', 'hi', 'mr', 'or', 'zh', 'ta', 'ms', 'es', 'fr', 'ar', 'sw'] as const

export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  or: 'Odia',
  zh: 'Chinese',
  ta: 'Tamil',
  ms: 'Malay',
  es: 'Spanish',
  fr: 'French',
  ar: 'Arabic',
  sw: 'Swahili',
}

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिंदी',
  mr: 'मराठी',
  or: 'ଓଡ଼ିଆ',
  zh: '简体中文',
  ta: 'தமிழ்',
  ms: 'Bahasa Melayu',
  es: 'Español',
  fr: 'Français',
  ar: 'العربية',
  sw: 'Kiswahili',
}

export const LANGUAGE_SHORT: Record<Language, string> = {
  en: 'EN',
  hi: 'हि',
  mr: 'मरा',
  or: 'ଓଡ',
  zh: '中文',
  ta: 'தமிழ்',
  ms: 'MS',
  es: 'ES',
  fr: 'FR',
  ar: 'ع',
  sw: 'SW',
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)
}

export function languageDir(lang: Language): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr'
}

export function toLiveBcp47(lang: Language): string {
  const map: Record<Language, string> = {
    en: 'en-IN',
    hi: 'hi-IN',
    mr: 'mr-IN',
    or: 'or-IN',
    zh: 'zh-Hans',
    ta: 'ta',
    ms: 'ms',
    es: 'es',
    fr: 'fr',
    ar: 'ar',
    sw: 'sw',
  }
  return map[lang]
}
