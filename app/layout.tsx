import type { Metadata } from 'next'
import { Geist_Mono } from 'next/font/google'
import { chillax } from '@/app/fonts/chillax'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/lib/i18n/context'
import { ThemeProvider } from '@/components/theme-provider'
import { SkipLink } from '@/components/skip-link'
import { AppClerkProvider } from '@/components/clerk-provider'
import { LocaleFonts } from '@/components/locale-fonts'

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-outlier-next',
  display: 'swap',
  // Marketing hero uses Chillax; defer mono preload to cut render-blocking fonts.
  preload: false,
})

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f6f8' },
    { media: '(prefers-color-scheme: dark)', color: '#161a22' },
  ],
  colorScheme: 'light dark',
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://catalyst-sooty.vercel.app'),
  title: {
    default: 'Catalyst — calm career tools for India',
    template: '%s · Catalyst',
  },
  description:
    'Sign in, save jobs and internships, draft a resume for each role, and practice a live AI interview in 11 languages.',
  keywords: ['jobs', 'career', 'resume', 'interview', 'AI', 'India', 'internship', 'Catalyst'],
  applicationName: 'Catalyst',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-icon', sizes: '180x180' }],
  },
  openGraph: {
    title: 'Catalyst — calm career tools for India',
    description:
      'Sign in, save jobs and internships, draft a resume for each role, and practice a live AI interview.',
    type: 'website',
    locale: 'en_IN',
    siteName: 'Catalyst',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Catalyst — calm career tools for India',
    description:
      'Sign in, save jobs and internships, draft a resume for each role, and practice a live AI interview.',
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
  const fontVariables = `${chillax.variable} ${geistMono.variable}`

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={fontVariables}>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html,body{margin:0;background:#f4f6f8;color:#1c2430}body{min-height:100vh}.hm-site{position:relative;min-height:100vh;background:#f7f4ec;color:#1c2430}.hm-hero{min-height:min(72vh,40rem);display:grid;align-content:center}.hm-wrap{width:min(1440px,calc(100% - 2rem));margin-inline:auto}',
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var m=document.cookie.match(/(?:^|; )__client_uat=([^;]*)/);var v=m?decodeURIComponent(m[1]||'').trim():'';if(v&&v!=='0')document.documentElement.classList.add('hm-expect-session')}catch(e){}})()",
          }}
        />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <AppClerkProvider>
            <LanguageProvider>
              <LocaleFonts />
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
