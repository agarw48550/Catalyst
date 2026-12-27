'use client'

import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { Sun, Moon, Monitor } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/context'

export function ThemeToggle() {
    const { theme, setTheme } = useTheme()
    const { t } = useLanguage()
    const [mounted, setMounted] = useState(false)

    useEffect(() => setMounted(true), [])

    if (!mounted) {
        return (
            <button className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border/50 text-muted-foreground" aria-label={t('tooltip.toggleTheme')}>
                <Monitor className="h-4 w-4" />
            </button>
        )
    }

    const cycleTheme = () => {
        if (theme === 'light') setTheme('dark')
        else if (theme === 'dark') setTheme('system')
        else setTheme('light')
    }

    return (
        <button
            onClick={cycleTheme}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border/50 hover:bg-accent transition-colors"
            aria-label={`${t('tooltip.currentTheme')}: ${theme}. ${t('tooltip.toggleTheme')}.`}
            title={`${t('tooltip.currentTheme')}: ${theme}`}
        >
            {theme === 'dark' ? (
                <Moon className="h-4 w-4" />
            ) : theme === 'light' ? (
                <Sun className="h-4 w-4" />
            ) : (
                <Monitor className="h-4 w-4" />
            )}
        </button>
    )
}
