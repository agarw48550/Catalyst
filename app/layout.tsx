import type { Metadata } from 'next'
import { Geist_Mono, Noto_Sans_Devanagari, Noto_Sans_Oriya } from 'next/font/google'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/lib/i18n/context'
import { ThemeProvider } from '@/components/theme-provider'
import { ClerkProvider } from '@clerk/nextjs'

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-outlier-next',
})

const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-devanagari',
})

const notoSansOriya = Noto_Sans_Oriya({
  subsets: ['oriya'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-oriya',
})

export const metadata: Metadata = {
  title: 'Catalyst',
  description: 'Build or tailor a resume, search live remote roles, and practice a live AI interview in English, Hindi, Marathi, or Odia.',
  keywords: ['jobs', 'career', 'resume', 'interview', 'AI', 'India', 'internship'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <head>
          <link
            href="https://api.fontshare.com/v2/css?f[]=chillax@500,600&display=swap"
            rel="stylesheet"
          />
        </head>
        <body
          className={`${geistMono.variable} ${notoSansDevanagari.variable} ${notoSansOriya.variable} antialiased`}
          style={{
            // Prefer Chillax from Fontshare; keep Geist Mono as the outlier token.
            ['--font-outlier' as string]: 'var(--font-outlier-next), ui-monospace, monospace',
            ['--font-sans' as string]: '"Chillax", ui-rounded, ui-sans-serif, sans-serif',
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
    </ClerkProvider>
  )
}
