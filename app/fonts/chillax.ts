import localFont from 'next/font/local'

/** Self-hosted Chillax — latin subset via Fontshare source files, display swap + preload.
 * Ship one weight on the critical path (display uses 600); 500 synthesizes from it. */
export const chillax = localFont({
  src: [{ path: './Chillax-Semibold.woff2', weight: '500 600', style: 'normal' }],
  variable: '--font-chillax',
  display: 'swap',
  preload: true,
  fallback: ['ui-rounded', 'ui-sans-serif', 'system-ui', 'sans-serif'],
})
