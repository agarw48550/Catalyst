import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Investor pitch',
  description:
    'A public walkthrough of Catalyst with sample demos. No sign-in, no live AI, and no saved user data.',
  robots: { index: true, follow: true },
}

export default function PitchLayout({ children }: { children: React.ReactNode }) {
  return children
}
