import { ClerkAuthStage } from '@/components/auth/clerk-auth-stage'
import { AuthUnavailable, clerkPublishableKeyConfigured } from '@/components/auth/auth-unavailable'

export default function SignupPage() {
  if (!clerkPublishableKeyConfigured()) {
    return <AuthUnavailable mode="sign-up" />
  }
  return <ClerkAuthStage mode="sign-up" />
}
