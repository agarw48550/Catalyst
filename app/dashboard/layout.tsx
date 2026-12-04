import { AppClerkProvider } from '@/components/clerk-provider'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppClerkProvider>{children}</AppClerkProvider>
}
