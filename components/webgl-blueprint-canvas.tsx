'use client'

import { useEffect, useRef } from 'react'

const PLANE_VERTEX = /* glsl */ `
  attribute vec2 uv;
  attribute vec3 position;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += sin(uTime * 0.45 + uPhase + position.x * 1.2) * 0.07;
    pos.y += cos(uTime * 0.32 + uPhase) * 0.045;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const PLANE_FRAGMENT = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    float edge = smoothstep(0.0, 0.1, vUv.x) * smoothstep(0.0, 0.1, vUv.y)
      * smoothstep(0.0, 0.1, 1.0 - vUv.x) * smoothstep(0.0, 0.1, 1.0 - vUv.y);
    float grid = step(0.9, fract(vUv.x * 7.0)) + step(0.9, fract(vUv.y * 9.0));
    float wash = 0.42 + grid * 0.22;
    float alpha = wash * edge * uAlpha;
    gl_FragColor = vec4(uColor, alpha);
  }
`

const TARGET_FPS = 30
const FRAME_MS = 1000 / TARGET_FPS
const MAX_DPR = 1.5

/** Skip WebGL on constrained devices (software GL / low cores / low memory). */
export function shouldSkipWebglHero(): boolean {
  if (typeof navigator === 'undefined') return true
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const cores = navigator.hardwareConcurrency || 0
  if (typeof memory === 'number' && memory > 0 && memory <= 4) return true
  if (cores > 0 && cores <= 4) return true
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 48rem)').matches) return true
  return false
}

/**
 * Lightweight WebGL hero backdrop (OGL) for browsers without WebGPU.
 * Sized to the hero parent only; paused off-screen / hidden tab; ~30fps; DPR ≤ 1.5.
 */
export function WebglBlueprintCanvas({ paused = false }: { paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || paused) return
    if (shouldSkipWebglHero()) return

    let disposed = false
    let stop: (() => void) | undefined
    let raf = 0
    let running = true
    let lastFrame = 0

    void (async () => {
      try {
        const { Renderer, Camera, Transform, Plane, Mesh, Program } = await import('ogl')
        if (disposed) return

        const renderer = new Renderer({
          canvas,
          alpha: true,
          antialias: false,
          dpr: Math.min(window.devicePixelRatio || 1, MAX_DPR),
        })
        const gl = renderer.gl
        gl.clearColor(0, 0, 0, 0)

        const camera = new Camera(gl, { fov: 34, near: 0.1, far: 40 })
        camera.position.z = 7.0

        const scene = new Transform()
        const geometry = new Plane(gl, { width: 2.5, height: 3.2 })
        const sheets: Array<{ mesh: InstanceType<typeof Mesh>; phase: number; spin: number }> = []
        // Stronger sage / kraft / ink so the stage reads on paper without glow.
        const palette: Array<[number, number, number]> = [
          [0.14, 0.42, 0.36],
          [0.72, 0.52, 0.22],
          [0.16, 0.24, 0.4],
          [0.22, 0.52, 0.44],
        ]

        for (let i = 0; i < 4; i += 1) {
          const program = new Program(gl, {
            vertex: PLANE_VERTEX,
            fragment: PLANE_FRAGMENT,
            uniforms: {
              uTime: { value: 0 },
              uPhase: { value: i * 1.15 },
              uColor: { value: palette[i % palette.length] },
              uAlpha: { value: 0.72 + i * 0.06 },
            },
            transparent: true,
            depthTest: false,
            cullFace: false,
          })
          const mesh = new Mesh(gl, { geometry, program })
          mesh.position.set((i - 1.5) * 0.95, (i % 2 === 0 ? 0.4 : -0.4) + i * 0.04, -i * 0.32)
          mesh.rotation.x = -0.32 + i * 0.04
          mesh.rotation.y = 0.38 - i * 0.11
          mesh.rotation.z = (i - 1.5) * 0.07
          mesh.setParent(scene)
          sheets.push({ mesh, phase: i * 1.15, spin: 0.06 + i * 0.012 })
        }

        const particleCount = 24
        const dustGeom = new Plane(gl, { width: 0.06, height: 0.06 })
        const dustProgram = new Program(gl, {
          vertex: /* glsl */ `
            attribute vec3 position;
            uniform mat4 modelViewMatrix;
            uniform mat4 projectionMatrix;
            void main() {
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragment: /* glsl */ `
            precision mediump float;
            void main() {
              gl_FragColor = vec4(0.18, 0.42, 0.34, 0.55);
            }
          `,
          transparent: true,
          depthTest: false,
        })
        const dust: Array<InstanceType<typeof Mesh>> = []
        for (let i = 0; i < particleCount; i += 1) {
          const mesh = new Mesh(gl, { geometry: dustGeom, program: dustProgram })
          mesh.position.set(
            (Math.random() - 0.5) * 7,
            (Math.random() - 0.5) * 4.2,
            (Math.random() - 0.5) * 2.5 - 1
          )
          mesh.setParent(scene)
          dust.push(mesh)
        }

        const resize = () => {
          const parent = canvas.parentElement
          // Never fall back to full document height — keep the hero box only.
          const width = Math.max(1, parent?.clientWidth || canvas.clientWidth || 1)
          const height = Math.max(1, parent?.clientHeight || canvas.clientHeight || 1)
          renderer.setSize(width, height)
          camera.perspective({ aspect: width / height })
        }
        resize()

        const ro =
          typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(() => {
                if (!disposed) resize()
              })
            : null
        if (canvas.parentElement && ro) ro.observe(canvas.parentElement)
        window.addEventListener('resize', resize)

        const start = performance.now()
        const draw = (now: number) => {
          const t = (now - start) / 1000
          for (const sheet of sheets) {
            sheet.mesh.program.uniforms.uTime.value = t
            sheet.mesh.rotation.y += sheet.spin * 0.008
            sheet.mesh.position.y += Math.sin(t * 0.55 + sheet.phase) * 0.0006
          }
          for (let i = 0; i < dust.length; i += 1) {
            dust[i].position.y += Math.sin(t * 0.5 + i) * 0.0015
            dust[i].position.x += Math.cos(t * 0.28 + i * 0.2) * 0.001
          }
          scene.rotation.y = Math.sin(t * 0.1) * 0.07
          renderer.render({ scene, camera })
        }

        const tick = (now: number) => {
          if (disposed) return
          raf = window.requestAnimationFrame(tick)
          if (!running) return
          if (document.visibilityState === 'hidden') return
          if (now - lastFrame < FRAME_MS) return
          lastFrame = now
          draw(now)
        }

        const setRunning = (next: boolean) => {
          running = next
          if (next) {
            lastFrame = 0
            raf = window.requestAnimationFrame(tick)
          }
        }

        const onVisibility = () => {
          if (document.visibilityState === 'hidden') {
            running = false
          } else if (!disposed) {
            setRunning(true)
          }
        }
        document.addEventListener('visibilitychange', onVisibility)

        let io: IntersectionObserver | null = null
        if (typeof IntersectionObserver !== 'undefined') {
          io = new IntersectionObserver(
            (entries) => {
              const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0.05)
              setRunning(visible && document.visibilityState !== 'hidden')
            },
            { threshold: [0, 0.05, 0.2] }
          )
          io.observe(canvas)
        }

        // Initial paint + start loop.
        draw(performance.now())
        raf = window.requestAnimationFrame(tick)

        stop = () => {
          window.cancelAnimationFrame(raf)
          window.removeEventListener('resize', resize)
          document.removeEventListener('visibilitychange', onVisibility)
          ro?.disconnect()
          io?.disconnect()
          gl.getExtension('WEBGL_lose_context')?.loseContext()
        }
      } catch {
        // Keep CSS blueprint visible when WebGL init fails.
      }
    })()

    return () => {
      disposed = true
      stop?.()
    }
  }, [paused])

  if (paused || shouldSkipWebglHero()) {
    return <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />
  }

  return <canvas ref={canvasRef} className="hm-blueprint__canvas" data-testid="blueprint-webgl-canvas" />
}
