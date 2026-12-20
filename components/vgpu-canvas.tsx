'use client'

import { useEffect, useRef, useState } from 'react'

export function VgpuCanvas({ paused = false }: { paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [supported, setSupported] = useState(false)

  useEffect(() => {
    setSupported(typeof navigator !== 'undefined' && 'gpu' in navigator)
  }, [])

  useEffect(() => {
    if (!supported) return
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let stop: (() => void) | undefined

    void (async () => {
      try {
        const [{ clock, effect, frameLoop, init, surface }, shader] = await Promise.all([
          import('vgpu'),
          import('@/shaders/blueprint-halftone.wgsl'),
        ])
        if (disposed) return
        const gpu = await init()
        if (disposed) {
          gpu.dispose()
          return
        }
        const canvasSurface = surface(gpu, canvas, { dpr: [1, 2] })
        const drawing = effect(gpu, shader.default, {
          set: { params: { time: 0, texel: canvasSurface.texelSize } },
        })
        canvasSurface.onResize(() => drawing.set({ params: { texel: canvasSurface.texelSize } }))
        const time = clock(gpu)
        const loop = paused
          ? null
          : frameLoop(gpu, (frame) => {
              drawing.set({ params: { time: time.time } })
              frame.pass(canvasSurface, drawing)
            })
        if (paused) {
          drawing.set({ params: { time: 0 } })
          drawing.draw(canvasSurface)
        }
        stop = () => {
          loop?.stop()
          gpu.dispose()
        }
      } catch {
        setSupported(false)
      }
    })()

    return () => {
      disposed = true
      stop?.()
    }
  }, [supported, paused])

  if (!supported) {
    return <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />
  }

  return <canvas ref={canvasRef} className="hm-blueprint__canvas" data-testid="blueprint-canvas" />
}
