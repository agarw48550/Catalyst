'use client'

import { HandleSSOCallback } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useLanguage } from '@/lib/i18n/context'

export default function SSOCallbackPage() {
  const router = useRouter()
  const { t } = useLanguage()

  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <div className="hm-site hm-auth">
        <main id="main-content" className="hm-auth__wrap">
          <p className="hm-auth__lead" role="status">
            Sign-in is not ready yet.
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="hm-site hm-auth">
      <main id="main-content" className="hm-auth__wrap">
        <p className="hm-auth__lead" role="status">{t('callback.completing')}</p>
      </main>
      <HandleSSOCallback
        navigateToApp={({ session, decorateUrl }) => {
          if (session?.currentTask) return
          const url = decorateUrl('/dashboard')
          if (url.startsWith('http')) window.location.href = url
          else router.push(url)
        }}
        navigateToSignIn={() => router.push('/auth/login')}
        navigateToSignUp={() => router.push('/auth/signup')}
      />
    </div>
  )
}
