import { Noto_Sans_Oriya } from 'next/font/google'

export const notoSansOriya = Noto_Sans_Oriya({
  subsets: ['oriya', 'latin'],
  weight: ['400', '600'],
  variable: '--font-oriya',
  preload: false,
  display: 'swap',
  adjustFontFallback: false,
})
