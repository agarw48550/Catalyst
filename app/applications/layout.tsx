import { AppClerkProvider } from '@/components/clerk-provider'
import { AgeGate } from '@/components/age-gate'

export default function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppClerkProvider>
      <AgeGate>{children}</AgeGate>
    </AppClerkProvider>
  )
}
