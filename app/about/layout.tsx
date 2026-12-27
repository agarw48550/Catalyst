import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'About',
  description: 'Catalyst is a calm career workspace for students in India.',
}

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children
}
