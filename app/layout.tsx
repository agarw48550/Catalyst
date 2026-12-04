import type { Metadata } from 'next'
import { Geist_Mono, Noto_Sans_Devanagari, Noto_Sans_Oriya } from 'next/font/google'
import { chillax } from '@/app/fonts/chillax'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/lib/i18n/context'
import { ThemeProvider } from '@/components/theme-provider'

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

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://catalyst.example'),
  title: {
    default: 'Catalyst — calm career tools for India',
    template: '%s · Catalyst',
  },
  description:
    'Build or tailor a resume, search live remote roles, and practice a live AI interview in English, Hindi, Marathi, or Odia.',
  keywords: ['jobs', 'career', 'resume', 'interview', 'AI', 'India', 'internship', 'Catalyst'],
  applicationName: 'Catalyst',
  openGraph: {
    title: 'Catalyst — calm career tools for India',
    description:
      'Build or tailor a resume, search live remote roles, and practice a live AI interview.',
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
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
      </head>
      <body
        className={`${chillax.variable} ${geistMono.variable} ${notoSansDevanagari.variable} ${notoSansOriya.variable} antialiased`}
        style={{
          ['--font-outlier' as string]: 'var(--font-outlier-next), ui-monospace, monospace',
          ['--font-sans' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
          ['--font-display' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
          ['--font-body' as string]: 'var(--font-chillax), ui-rounded, ui-sans-serif, sans-serif',
        }}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-md focus:text-sm focus:font-medium focus:shadow-lg"
        >
          Skip to content
        </a>
        <ThemeProvider>
          <LanguageProvider>
            {children}
          </LanguageProvider>
        </ThemeProvider>
        <Toaster />
      </body>
    </html>
  )
}
