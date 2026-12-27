import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Interview practice',
  description: 'Sign in, save a role, and practice a live interview with a coaching report.',
}

export default function InterviewLayout({ children }: { children: React.ReactNode }) {
  return children
}
