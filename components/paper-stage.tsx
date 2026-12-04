'use client'

import dynamic from 'next/dynamic'
import { Component, useEffect, useState, type ReactNode } from 'react'

class MeshBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

const PaperMesh = dynamic(() => import('./paper-mesh'), { ssr: false })

export function PaperStage() {
  const [showCanvas, setShowCanvas] = useState(false)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) return
    let cancelled = false
    const start = () => {
      if (!cancelled) setShowCanvas(true)
    }
    const idle = window.requestIdleCallback?.(start, { timeout: 1600 })
    const timer = window.setTimeout(start, 900)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (typeof idle === 'number') window.cancelIdleCallback?.(idle)
    }
  }, [])

  useEffect(() => {
    const ready = () => setLive(true)
    window.addEventListener('catalyst-paper-ready', ready)
    return () => window.removeEventListener('catalyst-paper-ready', ready)
  }, [])

  function tilt(event: React.PointerEvent<HTMLDivElement>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--tilt-y', `${(x * 16).toFixed(2)}deg`)
    event.currentTarget.style.setProperty('--tilt-x', `${(y * -10).toFixed(2)}deg`)
  }

  function resetTilt(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.removeProperty('--tilt-x')
    event.currentTarget.style.removeProperty('--tilt-y')
  }

  return (
    <div className="hm-stage" onPointerMove={tilt} onPointerLeave={resetTilt} aria-hidden="true">
      <div className={`hm-stage__rig${live ? ' is-live' : ''}`}>
        <div className="hm-sheet hm-sheet--back" />
        <div className="hm-sheet hm-sheet--mint" />
        <div className="hm-sheet hm-sheet--front">
          <span />
          <span />
          <span />
          <span />
        </div>
        {showCanvas ? (
          <div className="hm-stage__mesh">
            <MeshBoundary>
              <PaperMesh />
            </MeshBoundary>
          </div>
        ) : null}
      </div>
    </div>
  )
}
