import { AgeGate } from '@/components/age-gate'

export default function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  return <AgeGate>{children}</AgeGate>
}
