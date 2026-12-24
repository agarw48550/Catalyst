'use client'

import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { Globe } from 'lucide-react'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { translations, type TranslationKey } from './translations'
import { isExtraLanguage, loadExtraLocale } from './extra-translations'
import { applyHomeLanding } from './home-landing'
import { applyResumeQaStrings } from './resume-qa-strings'
import { applyTrackerOnboardingStrings } from './tracker-onboarding-strings'
import {
    LANGUAGES,
    LANGUAGE_LABELS,
    LANGUAGE_SHORT,
    isLanguage,
    languageDir,
    type Language,
} from './languages'

interface LanguageContextType {
    lang: Language
    setLang: (lang: Language) => void
    t: (key: TranslationKey) => string
}

export const LANG_CYCLE: Language[] = [...LANGUAGES]
export const LANG_LABELS = LANGUAGE_LABELS
const LANG_SHORT = LANGUAGE_SHORT

const LanguageContext = createContext<LanguageContextType>({
    lang: 'en',
    setLang: () => { },
    t: (key) => key,
})

function applyDocumentLanguage(lang: Language) {
    document.documentElement.lang = lang
    document.documentElement.dir = languageDir(lang)
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
    // Always start as English on server + first client paint to avoid hydration mismatches.
    // Restore the saved locale after mount.
    const [lang, setLangState] = useState<Language>('en')
    const [ready, setReady] = useState(false)
    const [extraDicts, setExtraDicts] = useState<
        Partial<Record<Language, Record<string, string>>>
    >({})

    useEffect(() => {
        const saved = localStorage.getItem('catalyst-lang')
        const next = isLanguage(saved) ? saved : 'en'
        setLangState(next)
        applyDocumentLanguage(next)
        setReady(true)
    }, [])

    useEffect(() => {
        if (!ready) return
        applyDocumentLanguage(lang)
    }, [lang, ready])

    // Lazy-load non-English locales so signed-out marketing JS stays English-only.
    useEffect(() => {
        if (!isExtraLanguage(lang)) return
        let cancelled = false
        loadExtraLocale(lang).then((dict) => {
            if (cancelled) return
            const empty = Object.fromEntries(
                LANGUAGES.map((code) => [code, code === 'en' ? translations.en : {}])
            ) as Record<Language, Record<string, string>>
            empty[lang] = dict
            const applied = applyResumeQaStrings(applyHomeLanding(empty))
            const withTracker = {
                ...applied,
                [lang]: applyTrackerOnboardingStrings(lang, applied[lang]),
            }
            setExtraDicts((current) =>
                current[lang] ? current : { ...current, [lang]: withTracker[lang] }
            )
        })
        return () => {
            cancelled = true
        }
    }, [lang])

    const setLang = useCallback((newLang: Language) => {
        setLangState(newLang)
        localStorage.setItem('catalyst-lang', newLang)
        applyDocumentLanguage(newLang)
    }, [])

    const t = useCallback((key: TranslationKey): string => {
        const overlay = extraDicts[lang]
        if (overlay?.[key]) return overlay[key]
        return translations[lang]?.[key] || translations.en[key] || key
    }, [lang, extraDicts])

    return (
        <LanguageContext.Provider value={{ lang, setLang, t }}>
            {children}
        </LanguageContext.Provider>
    )
}

export function useLanguage() {
    return useContext(LanguageContext)
}

export function LanguageToggle() {
    const { lang, setLang, t } = useLanguage()
    const [mounted, setMounted] = useState(false)
    const [open, setOpen] = useState(false)

    useEffect(() => setMounted(true), [])

    useEffect(() => {
        const close = () => setOpen(false)
        window.addEventListener('resize', close)
        window.addEventListener('orientationchange', close)
        return () => {
            window.removeEventListener('resize', close)
            window.removeEventListener('orientationchange', close)
        }
    }, [])

    if (!mounted) {
        return (
            <button
                className="hm-lang-toggle flex min-h-11 items-center gap-1.5 rounded-full border border-border/50 px-3 py-1.5 text-xs font-medium text-muted-foreground"
                aria-label={`${LANG_SHORT.en} — ${t('tooltip.changeLanguage')}`}
            >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{LANG_SHORT.en}</span>
            </button>
        )
    }

    return (
        <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
                <button
                    className="hm-lang-toggle flex min-h-11 items-center gap-1.5 rounded-full border border-border/50 px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
                    aria-label={`${LANG_SHORT[lang]} — ${t('tooltip.currentLanguage')}: ${LANG_LABELS[lang]}. ${t('tooltip.changeLanguage')}.`}
                >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{LANG_SHORT[lang]}</span>
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="hm-lang-menu overflow-y-auto">
                {LANG_CYCLE.map((code) => (
                    <DropdownMenuItem
                        key={code}
                        active={code === lang}
                        className="hm-lang-menu__item min-h-11"
                        onSelect={() => setLang(code)}
                    >
                        {LANGUAGE_LABELS[code]}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
