import localFont from 'next/font/local'

/** Self-hosted Chillax — latin subset via Fontshare source files, display swap + preload. */
export const chillax = localFont({
  src: [
    { path: './Chillax-Medium.woff2', weight: '500', style: 'normal' },
    { path: './Chillax-Semibold.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-chillax',
  display: 'swap',
  preload: true,
  fallback: ['ui-rounded', 'ui-sans-serif', 'system-ui', 'sans-serif'],
})
