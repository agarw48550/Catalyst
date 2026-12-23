import { Noto_Sans_Arabic } from 'next/font/google'

export const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600'],
  variable: '--font-arabic',
  preload: false,
  display: 'swap',
  adjustFontFallback: false,
})
