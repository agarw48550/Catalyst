import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/dynamic', () => ({
  default: () => {
    function Stub() {
      return <div data-testid="blueprint-fallback" />
    }
    return Stub
  },
}))

describe('LazyVgpuCanvas', () => {
  it('loads the WebGPU stage through a dynamic import shell', async () => {
    const { LazyVgpuCanvas } = await import('../lazy-vgpu-canvas')
    render(<LazyVgpuCanvas />)
    await waitFor(() => {
      expect(screen.getByTestId('blueprint-fallback')).toBeInTheDocument()
    })
  })
})
