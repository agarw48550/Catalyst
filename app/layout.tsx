import type { Metadata } from 'next'
import {
  Geist_Mono,
  Noto_Sans_Arabic,
  Noto_Sans_Devanagari,
  Noto_Sans_Oriya,
  Noto_Sans_SC,
  Noto_Sans_Tamil,
} from 'next/font/google'
import { chillax } from '@/app/fonts/chillax'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/lib/i18n/context'
import { ThemeProvider } from '@/components/theme-provider'
import { SkipLink } from '@/components/skip-link'
import { AppClerkProvider } from '@/components/clerk-provider'

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-outlier-next',
  display: 'swap',
  preload: true,
})

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '600'],
  variable: '--font-devanagari',
  preload: false,
  display: 'swap',
  adjustFontFallback: true,
})

const notoSansOriya = Noto_Sans_Oriya({
  subsets: ['oriya'],
  weight: ['400', '600'],
  variable: '--font-oriya',
  preload: false,
  display: 'swap',
  adjustFontFallback: true,
})

const notoSansTamil = Noto_Sans_Tamil({
  subsets: ['tamil'],
  weight: ['400', '600'],
  variable: '--font-tamil',
  preload: false,
  display: 'swap',
  adjustFontFallback: true,
})

const notoSansSC = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-sc',
  preload: false,
  display: 'swap',
  adjustFontFallback: true,
})

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '600'],
  variable: '--font-arabic',
  preload: false,
  display: 'swap',
  adjustFontFallback: true,
})

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://catalyst.example'),
  title: {
    default: 'Catalyst — calm career tools for India',
    template: '%s · Catalyst',
  },
  description:
    'Sign in, save jobs and internships, draft a resume for each role, and practice a live AI interview in 11 languages.',
  keywords: ['jobs', 'career', 'resume', 'interview', 'AI', 'India', 'internship', 'Catalyst'],
  applicationName: 'Catalyst',
  openGraph: {
    title: 'Catalyst — calm career tools for India',
    description:
      'Sign in, save jobs and internships, draft a resume for each role, and practice a live AI interview.',
    type: 'website',
    locale: 'en_IN',
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
      </head>
      <body
        className={`${chillax.variable} ${geistMono.variable} ${notoSansDevanagari.variable} ${notoSansOriya.variable} ${notoSansTamil.variable} ${notoSansSC.variable} ${notoSansArabic.variable} antialiased`}
        style={{
          ['--font-outlier' as string]: 'var(--font-outlier-next), ui-monospace, monospace',
          ['--font-sans' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
          ['--font-display' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
          ['--font-body' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
        }}
      >
        <ThemeProvider>
          <AppClerkProvider>
            <LanguageProvider>
              <SkipLink />
              {children}
            </LanguageProvider>
          </AppClerkProvider>
        </ThemeProvider>
        <Toaster />
      </body>
    </html>
  )
}
