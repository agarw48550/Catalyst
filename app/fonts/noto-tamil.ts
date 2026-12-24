import { Noto_Sans_Tamil } from 'next/font/google'

export const notoSansTamil = Noto_Sans_Tamil({
  subsets: ['tamil', 'latin'],
  weight: ['400', '600'],
  variable: '--font-tamil',
  preload: false,
  display: 'swap',
  adjustFontFallback: false,
})
