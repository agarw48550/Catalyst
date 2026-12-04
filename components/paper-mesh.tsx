'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'

function tokenColor(name: string): string | null {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  if (!raw || typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = raw
  context.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
  if (alpha === 0) return null
  return `rgb(${red} ${green} ${blue})`
}

function ResumeSheet() {
  const group = useRef<Group>(null)
  const colors = useMemo(
    () => ({
      paper: tokenColor('--color-card'),
      pear: tokenColor('--color-accent'),
      mint: tokenColor('--color-mint'),
      ink: tokenColor('--color-rule'),
    }),
    []
  )

  useFrame((_, delta) => {
    if (!group.current || document.hidden) return
    group.current.rotation.y += delta * 0.28
  })

  useEffect(() => {
    if (colors.paper && colors.pear && colors.mint && colors.ink) {
      window.dispatchEvent(new Event('catalyst-paper-ready'))
    }
  }, [colors])

  if (!colors.paper || !colors.pear || !colors.mint || !colors.ink) return null

  return (
    <group ref={group} rotation={[0.05, -0.4, 0]}>
      <mesh position={[-0.05, 0.02, 0]} rotation={[0.08, 0.42, 0.05]}>
        <boxGeometry args={[1.5, 1.95, 0.028]} />
        <meshStandardMaterial color={colors.paper} />
      </mesh>
      <mesh position={[0.28, 0.08, 0.16]} rotation={[0.16, -0.28, -0.05]}>
        <boxGeometry args={[1.15, 1.55, 0.028]} />
        <meshStandardMaterial color={colors.mint} />
      </mesh>
      <mesh position={[0.05, -0.15, 0.42]} rotation={[1.15, 0.15, 0]}>
        <torusGeometry args={[1.28, 0.012, 8, 40]} />
        <meshStandardMaterial color={colors.pear} />
      </mesh>
      <mesh position={[-0.35, 0.35, 0.05]}>
        <boxGeometry args={[0.72, 0.02, 0.01]} />
        <meshStandardMaterial color={colors.ink} />
      </mesh>
    </group>
  )
}

export default function PaperMesh() {
  return (
    <Canvas
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      camera={{ position: [0, 0, 4.6], fov: 32 }}
    >
      <ambientLight intensity={1} />
      <directionalLight position={[2.2, 2.4, 3.2]} intensity={1.1} />
      <ResumeSheet />
    </Canvas>
  )
}
