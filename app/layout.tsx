import type { Metadata } from 'next'
import { Noto_Sans_Devanagari, Noto_Sans_Oriya, Poppins } from 'next/font/google'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/lib/i18n/context'
import { ThemeProvider } from '@/components/theme-provider'
import { ClerkProvider } from '@clerk/nextjs'

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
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
  title: 'Project Catalyst',
  description: 'Transform your job search with AI-powered resume building, interview preparation, and personalized job recommendations.',
  keywords: ['jobs', 'career', 'resume', 'interview', 'AI', 'India'],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body className={`${poppins.className} ${poppins.variable} ${notoSansDevanagari.variable} ${notoSansOriya.variable} antialiased`}>
          {/* Skip-to-content link for keyboard/screen-reader users */}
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
