import { Noto_Sans_Devanagari } from 'next/font/google'

export const notoSansDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '600'],
  variable: '--font-devanagari',
  preload: false,
  display: 'swap',
  adjustFontFallback: false,
})
