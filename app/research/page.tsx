'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Legacy marketing URL — application tracker is live on the dashboard. */
export default function ResearchPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/dashboard/tracker')
  }, [router])

  return null
}