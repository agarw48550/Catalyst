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

describe('LazyStageCanvas', () => {
  it('renders a fallback shell while choosing WebGPU or WebGL', async () => {
    const { LazyStageCanvas } = await import('../lazy-stage-canvas')
    render(<LazyStageCanvas />)
    await waitFor(() => {
      expect(screen.getByTestId('blueprint-fallback')).toBeInTheDocument()
    })
  })
})
