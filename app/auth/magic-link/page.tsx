import { redirect } from 'next/navigation'

export default function MagicLinkRedirectPage() {
  redirect('/auth/login')
}
