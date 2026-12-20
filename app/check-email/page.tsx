import { redirect } from 'next/navigation'

export default function CheckEmailRedirectPage() {
  redirect('/auth/signup')
}
