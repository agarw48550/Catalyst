import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { VgpuCanvas } from '../vgpu-canvas'

describe('VgpuCanvas', () => {
  it('renders the CSS fallback when WebGPU is missing', () => {
    render(<VgpuCanvas />)
    expect(screen.getByTestId('blueprint-fallback')).toBeInTheDocument()
  })
})
