'use client'

import dynamic from 'next/dynamic'

/** Code-split WebGPU stage so marketing first paint stays lean. */
export const LazyVgpuCanvas = dynamic(
  () => import('@/components/vgpu-canvas').then((mod) => mod.VgpuCanvas),
  {
    ssr: false,
    loading: () => <div className="hm-blueprint__fallback" data-testid="blueprint-fallback" />,
  }
)
