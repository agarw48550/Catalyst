import { RedirectIfSignedIn } from '@/components/auth/redirect-if-signed-in'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RedirectIfSignedIn />
      {children}
    </>
  )
}
