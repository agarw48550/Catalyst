'use client'

import { useEffect, useState } from 'react'
import { LazyStageCanvas } from '@/components/lazy-stage-canvas'

/**
 * Decorative stage behind marketing/app pages.
 * Use `staticBackground` on long scroll pages (job results, settings) so WebGPU
 * and CSS drift animations do not freeze the main thread while scrolling.
 * Under prefers-reduced-motion the GPU chunk is never downloaded.
 */
export function BlueprintStage({
  quiet = false,
  staticBackground = false,
}: {
  quiet?: boolean
  staticBackground?: boolean
}) {
  const [ready, setReady] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setReduceMotion(reduce)
    if (staticBackground || reduce) {
      // Never arm the GPU canvas path when motion is reduced or static.
      setReady(false)
      return
    }
    let cancelled = false
    const enable = () => {
      if (!cancelled) setReady(true)
    }
    const ric = window.requestIdleCallback?.bind(window)
    if (ric) {
      const id = ric(enable, { timeout: 1600 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }
    const timer = window.setTimeout(enable, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [staticBackground])

  const className = [
    'hm-blueprint',
    quiet ? 'hm-blueprint--quiet' : '',
    staticBackground || reduceMotion ? 'hm-blueprint--static' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const loadCanvas = ready && !staticBackground && !reduceMotion

  return (
    <div className={className} aria-hidden="true">
      <div className="hm-blueprint__grid" />
      <div className="hm-blueprint__halftone" />
      <div className="hm-blueprint__shapes">
        <span />
        <span />
        <span />
      </div>
      {loadCanvas ? <LazyStageCanvas /> : null}
    </div>
  )
}
