/**
 * i18n Translation Tests
 * Ensures all languages have complete key coverage and the toggle cycles correctly.
 */
import { describe, it, expect } from 'vitest'
import { translations } from '../translations'

const enKeys = Object.keys(translations.en).sort()

describe('translations completeness', () => {
    it('Hindi (hi) has every key that English (en) has', () => {
        const hiKeys = Object.keys(translations.hi).sort()
        expect(hiKeys).toEqual(enKeys)
    })

    it('Marathi (mr) has every key that English (en) has', () => {
        const mrKeys = Object.keys(translations.mr).sort()
        expect(mrKeys).toEqual(enKeys)
    })

    it('Odia (or) has every key that English (en) has', () => {
        const orKeys = Object.keys(translations.or).sort()
        expect(orKeys).toEqual(enKeys)
    })

    it('no translation value is empty or just whitespace', () => {
        for (const lang of ['en', 'hi', 'mr', 'or'] as const) {
            for (const [key, value] of Object.entries(translations[lang])) {
                expect(value.trim().length, `${lang}.${key} is empty`).toBeGreaterThan(0)
            }
        }
    })
})

describe('Language type coverage', () => {
    it('translations object has en, hi, mr, and or', () => {
        expect(Object.keys(translations).sort()).toEqual(['en', 'hi', 'mr', 'or'])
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

        for (const language of ['en', 'hi', 'mr', 'or'] as const) {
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

        for (const language of ['en', 'hi', 'mr', 'or'] as const) {
            for (const key of keys) {
                expect(translations[language]).toHaveProperty(key)
            }
        }
    })
})
