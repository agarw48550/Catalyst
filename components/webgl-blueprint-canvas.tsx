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
    pos.z += sin(uTime * 0.55 + uPhase + position.x * 1.4) * 0.08;
    pos.y += cos(uTime * 0.4 + uPhase) * 0.05;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const PLANE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(0.0, 0.08, vUv.y)
      * smoothstep(0.0, 0.08, 1.0 - vUv.x) * smoothstep(0.0, 0.08, 1.0 - vUv.y);
    float grid = step(0.92, fract(vUv.x * 8.0)) + step(0.92, fract(vUv.y * 10.0));
    float alpha = (0.22 + grid * 0.12) * edge * uAlpha;
    gl_FragColor = vec4(uColor, alpha);
  }
`

/**
 * Lightweight WebGL hero backdrop (OGL) for browsers without WebGPU.
 * Soft drifting planes + particle dust — creative motion without three.js.
 */
export function WebglBlueprintCanvas({ paused = false }: { paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || paused) return

    let disposed = false
    let stop: (() => void) | undefined

    void (async () => {
      try {
        const { Renderer, Camera, Transform, Plane, Mesh, Program } = await import('ogl')
        if (disposed) return

        const renderer = new Renderer({
          canvas,
          alpha: true,
          antialias: true,
          dpr: Math.min(window.devicePixelRatio || 1, 1.75),
        })
        const gl = renderer.gl
        gl.clearColor(0, 0, 0, 0)

        const camera = new Camera(gl, { fov: 32, near: 0.1, far: 40 })
        camera.position.z = 7.2

        const scene = new Transform()
        const geometry = new Plane(gl, { width: 2.4, height: 3.1 })
        const sheets: Array<{ mesh: InstanceType<typeof Mesh>; phase: number; spin: number }> = []
        const palette: Array<[number, number, number]> = [
          [0.12, 0.32, 0.28],
          [0.55, 0.42, 0.22],
          [0.18, 0.22, 0.34],
          [0.2, 0.45, 0.38],
        ]

        for (let i = 0; i < 5; i += 1) {
          const program = new Program(gl, {
            vertex: PLANE_VERTEX,
            fragment: PLANE_FRAGMENT,
            uniforms: {
              uTime: { value: 0 },
              uPhase: { value: i * 1.15 },
              uColor: { value: palette[i % palette.length] },
              uAlpha: { value: 0.55 + i * 0.07 },
            },
            transparent: true,
            depthTest: false,
            cullFace: false,
          })
          const mesh = new Mesh(gl, { geometry, program })
          mesh.position.set((i - 2) * 0.85, (i % 2 === 0 ? 0.35 : -0.45) + i * 0.05, -i * 0.35)
          mesh.rotation.x = -0.35 + i * 0.04
          mesh.rotation.y = 0.4 - i * 0.12
          mesh.rotation.z = (i - 2) * 0.08
          mesh.setParent(scene)
          sheets.push({ mesh, phase: i * 1.15, spin: 0.08 + i * 0.015 })
        }

        const particleCount = 48
        const dustGeom = new Plane(gl, { width: 0.05, height: 0.05 })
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
            precision highp float;
            void main() {
              gl_FragColor = vec4(0.15, 0.35, 0.3, 0.35);
            }
          `,
          transparent: true,
          depthTest: false,
        })
        const dust: Array<InstanceType<typeof Mesh>> = []
        for (let i = 0; i < particleCount; i += 1) {
          const mesh = new Mesh(gl, { geometry: dustGeom, program: dustProgram })
          mesh.position.set(
            (Math.random() - 0.5) * 8,
            (Math.random() - 0.5) * 5,
            (Math.random() - 0.5) * 3 - 1
          )
          mesh.setParent(scene)
          dust.push(mesh)
        }

        const resize = () => {
          const parent = canvas.parentElement
          const width = parent?.clientWidth || window.innerWidth
          const height = parent?.clientHeight || window.innerHeight
          renderer.setSize(width, height)
          camera.perspective({ aspect: width / Math.max(height, 1) })
        }
        resize()
        window.addEventListener('resize', resize)

        let frame = 0
        const start = performance.now()
        const tick = () => {
          if (disposed) return
          frame = window.requestAnimationFrame(tick)
          const t = (performance.now() - start) / 1000
          for (const sheet of sheets) {
            sheet.mesh.program.uniforms.uTime.value = t
            sheet.mesh.rotation.y += sheet.spin * 0.01
            sheet.mesh.position.y += Math.sin(t * 0.7 + sheet.phase) * 0.0008
          }
          for (let i = 0; i < dust.length; i += 1) {
            dust[i].position.y += Math.sin(t * 0.6 + i) * 0.002
            dust[i].position.x += Math.cos(t * 0.35 + i * 0.2) * 0.0015
          }
          scene.rotation.y = Math.sin(t * 0.12) * 0.08
          renderer.render({ scene, camera })
        }
        tick()

        stop = () => {
          window.cancelAnimationFrame(frame)
          window.removeEventListener('resize', resize)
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

  if (paused) {
    return <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />
  }

  return <canvas ref={canvasRef} className="hm-blueprint__canvas" data-testid="blueprint-webgl-canvas" />
}
