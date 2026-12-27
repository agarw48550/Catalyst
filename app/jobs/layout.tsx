import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Job search',
  description: 'Search jobs and internships, then save a role after you sign in.',
}

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return children
}
