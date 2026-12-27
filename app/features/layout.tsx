import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Features',
  description: 'Resume builder, job search, interview practice, and an application tracker.',
}

export default function FeaturesLayout({ children }: { children: React.ReactNode }) {
  return children
}
