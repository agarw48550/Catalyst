/**
 * i18n Translation Tests
 * Ensures all languages have complete key coverage and non-English values are translated.
 */
import { describe, it, expect } from 'vitest'
import { LANGUAGES } from '../languages'
import { translations } from '../translations'

const enKeys = Object.keys(translations.en).sort()
const ALLOW_IDENTICAL = new Set([
  'builder.linkedin',
  'resume.pdfButton',
  'resume.downloadDocx',
  'resume.googleDocsPlaceholder',
  'resume.canvaPlaceholder',
  'coldEmail.toPlaceholder',
])

describe('translations completeness', () => {
    it.each(LANGUAGES.filter((code) => code !== 'en'))('%s has every key that English has', (language) => {
        expect(Object.keys(translations[language]).sort()).toEqual(enKeys)
    })

    it('no translation value is empty or just whitespace', () => {
        for (const lang of LANGUAGES) {
            for (const [key, value] of Object.entries(translations[lang])) {
                expect(value.trim().length, `${lang}.${key} is empty`).toBeGreaterThan(0)
            }
        }
    })

    it('non-English values are not identical to English except the allowlist', () => {
        for (const lang of LANGUAGES.filter((code) => code !== 'en')) {
            for (const key of enKeys) {
                if (ALLOW_IDENTICAL.has(key)) continue
                expect(translations[lang][key as keyof typeof translations.en], `${lang}.${key}`).not.toBe(
                    translations.en[key as keyof typeof translations.en],
                )
            }
        }
    })
})

describe('Language type coverage', () => {
    it('translations object has all 11 launch languages', () => {
        expect(Object.keys(translations).sort()).toEqual([...LANGUAGES].sort())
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
                expect(translations[language]).toHaveProperty(key)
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
                expect(translations[language]).toHaveProperty(key)
            }
        }
    })
})
