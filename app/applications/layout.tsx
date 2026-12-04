import { AppClerkProvider } from '@/components/clerk-provider'

export default function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  return <AppClerkProvider>{children}</AppClerkProvider>
}
