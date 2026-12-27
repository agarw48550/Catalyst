import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Job search',
  description: 'Search jobs and internships, then save a role after you sign in.',
  alternates: { canonical: '/jobs' },
}

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return children
}
