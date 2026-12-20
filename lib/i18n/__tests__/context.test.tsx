import { act, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LanguageProvider, useLanguage } from '../context'
import type { Language } from '../languages'

let setLanguage: (language: Language) => void

function LanguageProbe() {
    setLanguage = useLanguage().setLang
    return null
}

describe('LanguageProvider', () => {
    it('updates the document language when the UI language changes', () => {
        document.documentElement.lang = 'en'
        render(
            <LanguageProvider>
                <LanguageProbe />
            </LanguageProvider>,
        )

        act(() => setLanguage('mr'))

        expect(document.documentElement.lang).toBe('mr')
        expect(document.documentElement.dir).toBe('ltr')
    })

    it('sets dir=rtl when Arabic is selected', () => {
        document.documentElement.lang = 'en'
        document.documentElement.dir = 'ltr'
        render(
            <LanguageProvider>
                <LanguageProbe />
            </LanguageProvider>,
        )

        act(() => setLanguage('ar'))

        expect(document.documentElement.lang).toBe('ar')
        expect(document.documentElement.dir).toBe('rtl')
    })
})
