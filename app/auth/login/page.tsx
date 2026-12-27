import { ClerkAuthStage } from '@/components/auth/clerk-auth-stage'
import { AuthUnavailable, clerkPublishableKeyConfigured } from '@/components/auth/auth-unavailable'

export default function LoginPage() {
  if (!clerkPublishableKeyConfigured()) {
    return <AuthUnavailable mode="sign-in" />
  }
  return <ClerkAuthStage mode="sign-in" />
}
