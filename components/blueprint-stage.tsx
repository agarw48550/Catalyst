'use client'

import { useEffect, useState } from 'react'
import { LazyVgpuCanvas } from '@/components/lazy-vgpu-canvas'

/**
 * Decorative stage behind marketing/app pages.
 * Use `staticBackground` on long scroll pages (job results, settings) so WebGPU
 * and CSS drift animations do not freeze the main thread while scrolling.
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
      setReady(true)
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
    staticBackground ? 'hm-blueprint--static' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={className} aria-hidden="true">
      <div className="hm-blueprint__grid" />
      <div className="hm-blueprint__halftone" />
      <div className="hm-blueprint__shapes">
        <span />
        <span />
        <span />
      </div>
      {ready && !staticBackground ? <LazyVgpuCanvas paused={reduceMotion} /> : null}
    </div>
  )
}
