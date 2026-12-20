import { AgeGate } from '@/components/age-gate'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AgeGate>{children}</AgeGate>
}
