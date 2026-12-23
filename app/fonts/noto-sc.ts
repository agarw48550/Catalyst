import { Noto_Sans_SC } from 'next/font/google'

export const notoSansSC = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-sc',
  preload: false,
  display: 'swap',
  adjustFontFallback: false,
})
