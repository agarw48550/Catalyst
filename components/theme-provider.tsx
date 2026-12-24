'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    return (
        <NextThemesProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
            // Avoid flashing / mismatched theme text attributes before the client resolves system preference.
            enableColorScheme={false}
        >
            {children}
        </NextThemesProvider>
    )
}
