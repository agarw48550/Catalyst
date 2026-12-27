import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Sign up',
  description: 'Create a Catalyst account to save jobs, draft resumes, and practice interviews.',
}

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children
}
