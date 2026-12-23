'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

const LazyVgpuCanvas = dynamic(
  () => import('@/components/vgpu-canvas').then((mod) => mod.VgpuCanvas),
  {
    ssr: false,
    loading: () => <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />,
  }
)

const LazyWebglCanvas = dynamic(
  () => import('@/components/webgl-blueprint-canvas').then((mod) => mod.WebglBlueprintCanvas),
  {
    ssr: false,
    loading: () => <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />,
  }
)

type StageKind = 'none' | 'webgpu' | 'webgl'

/**
 * Pick WebGPU when available, otherwise a lightweight WebGL scene.
 * Callers must gate on reduced-motion / staticBackground before mounting.
 */
export function LazyStageCanvas({ paused = false }: { paused?: boolean }) {
  const [kind, setKind] = useState<StageKind>('none')

  useEffect(() => {
    let cancelled = false
    const pick = async () => {
      const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator
      if (hasGpu) {
        try {
          const adapter = await (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu?.requestAdapter()
          if (!cancelled && adapter) {
            setKind('webgpu')
            return
          }
        } catch {
          // fall through to WebGL
        }
      }
      if (!cancelled) setKind('webgl')
    }
    void pick()
    return () => {
      cancelled = true
    }
  }, [])

  if (kind === 'webgpu') return <LazyVgpuCanvas paused={paused} />
  if (kind === 'webgl') return <LazyWebglCanvas paused={paused} />
  return <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />
}
