/**
 * i18n Translation Tests
 * Ensures all languages have complete key coverage and non-English values are translated.
 */
import { beforeAll, describe, it, expect } from 'vitest'
import { LANGUAGES, type Language } from '../languages'
import { translations } from '../translations'
import { EXTRA_LANGUAGES, loadAllExtraTranslations } from '../extra-translations'
import { applyHomeLanding } from '../home-landing'
import { applyResumeQaStrings } from '../resume-qa-strings'
import { applyTrackerOnboardingStrings } from '../tracker-onboarding-strings'

const enKeys = Object.keys(translations.en).sort()
const ALLOW_IDENTICAL = new Set([
  'builder.linkedin',
  'resume.pdfButton',
  'resume.downloadDocx',
  'resume.googleDocsPlaceholder',
  'resume.canvaPlaceholder',
  'coldEmail.toPlaceholder',
  // Proper-noun country labels that stay Latin in some locales.
  'jobs.country.IN',
  'jobs.country.SG',
  'jobs.country.US',
  'jobs.country.GB',
  'jobs.country.AU',
  'jobs.country.CA',
])

type Dict = Record<string, string>
let allTranslations: Record<Language, Dict> = {
  en: translations.en,
  hi: {},
  mr: {},
  or: {},
  zh: {},
  ta: {},
  ms: {},
  es: {},
  fr: {},
  ar: {},
  sw: {},
}

beforeAll(async () => {
  const extras = await loadAllExtraTranslations()
  const merged = {
    en: translations.en,
    ...extras,
  } as Record<Language, Dict>
  const withLanding = applyResumeQaStrings(
    applyHomeLanding(merged as Record<Language, Record<string, string>>)
  ) as Record<Language, Dict>
  allTranslations = Object.fromEntries(
    LANGUAGES.map((lang) => [lang, applyTrackerOnboardingStrings(lang, withLanding[lang])]),
  ) as unknown as Record<Language, Dict>
})

describe('translations completeness', () => {
    it.each(LANGUAGES.filter((code) => code !== 'en'))('%s has every key that English has', (language) => {
        expect(Object.keys(allTranslations[language]).sort()).toEqual(enKeys)
    })

    it('no translation value is empty or just whitespace', () => {
        for (const lang of LANGUAGES) {
            for (const [key, value] of Object.entries(allTranslations[lang])) {
                expect(String(value).trim().length, `${lang}.${key} is empty`).toBeGreaterThan(0)
            }
        }
    })

    it('non-English values are not identical to English except the allowlist', () => {
        for (const lang of LANGUAGES.filter((code) => code !== 'en')) {
            for (const key of enKeys) {
                if (ALLOW_IDENTICAL.has(key)) continue
                expect(allTranslations[lang][key], `${lang}.${key}`).not.toBe(allTranslations.en[key])
            }
        }
    })
})

describe('Language type coverage', () => {
    it('client bundle ships English only; other locales load on demand', () => {
        expect(Object.keys(translations).sort()).toEqual(['en'])
        expect([...EXTRA_LANGUAGES].sort()).toEqual(
          ['ar', 'es', 'fr', 'hi', 'mr', 'ms', 'or', 'sw', 'ta', 'zh'].sort()
        )
    })

    it('full dictionary covers all 11 launch languages', () => {
        expect(Object.keys(allTranslations).sort()).toEqual([...LANGUAGES].sort())
    })
})

describe('interview UX controls', () => {
    it('translates thinking, pace, and repeat controls in every language', () => {
        const keys = [
            'apps.interviewThinking',
            'apps.interviewPaceLabel',
            'apps.interviewPaceSlow',
            'apps.interviewPaceNormal',
            'apps.interviewPaceFast',
            'apps.interviewRepeatQuestion',
        ] as const

        for (const language of LANGUAGES) {
            for (const key of keys) {
                expect(allTranslations[language]).toHaveProperty(key)
            }
        }
    })
})

describe('launch UI dictionary coverage', () => {
    it('translates builder, checker, and tooltip chrome in every language', () => {
        const keys = [
            'builder.contact',
            'builder.resumePreview',
            'builder.useResume',
            'resume.scoreBreakdown',
            'resume.priorityFixesTitle',
            'resume.bulletRewritesTitle',
            'tooltip.changeLanguage',
            'tooltip.currentLanguage',
            'tooltip.toggleTheme',
            'tooltip.currentTheme',
            'tooltip.showPassword',
            'tooltip.hidePassword',
        ] as const

        for (const language of LANGUAGES) {
            for (const key of keys) {
                expect(allTranslations[language]).toHaveProperty(key)
            }
        }
    })
})
