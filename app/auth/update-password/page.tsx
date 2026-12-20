import { redirect } from 'next/navigation'

export default function UpdatePasswordRedirectPage() {
  redirect('/auth/login')
}
