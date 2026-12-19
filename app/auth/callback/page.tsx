import { redirect } from 'next/navigation'

export default function AuthCallbackRedirectPage() {
  redirect('/auth/sso-callback')
}
