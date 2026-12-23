import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const lazyStageMock = vi.fn(() => <div data-testid="lazy-stage" />)

vi.mock('@/components/lazy-stage-canvas', () => ({
  LazyStageCanvas: () => lazyStageMock(),
}))

describe('BlueprintStage', () => {
  beforeEach(() => {
    lazyStageMock.mockClear()
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion: reduce'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      }))
    )
  })

  it('does not mount the GPU canvas when prefers-reduced-motion is set', async () => {
    const { BlueprintStage } = await import('../blueprint-stage')
    render(<BlueprintStage />)
    await waitFor(() => {
      expect(lazyStageMock).not.toHaveBeenCalled()
    })
  })
})
