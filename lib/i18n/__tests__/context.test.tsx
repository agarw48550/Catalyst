import { act, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LanguageProvider, useLanguage } from '../context'

let setLanguage: (language: 'mr') => void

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
    })
})
