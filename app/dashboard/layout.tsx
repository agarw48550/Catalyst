import { AgeGate } from '@/components/age-gate'
import { OnboardingGate } from '@/components/onboarding-gate'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AgeGate>
      <OnboardingGate>{children}</OnboardingGate>
    </AgeGate>
  )
}
