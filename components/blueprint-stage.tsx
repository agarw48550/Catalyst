'use client'

import { useEffect, useState } from 'react'
import { VgpuCanvas } from '@/components/vgpu-canvas'

export function BlueprintStage({ quiet = false }: { quiet?: boolean }) {
  const [ready, setReady] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setReduceMotion(reduce)
    if (reduce) {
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
  }, [])

  return (
    <div className={`hm-blueprint${quiet ? ' hm-blueprint--quiet' : ''}`} aria-hidden="true">
      <div className="hm-blueprint__grid" />
      <div className="hm-blueprint__halftone" />
      <div className="hm-blueprint__shapes">
        <span />
        <span />
        <span />
      </div>
      {ready ? <VgpuCanvas paused={reduceMotion} /> : null}
    </div>
  )
}
