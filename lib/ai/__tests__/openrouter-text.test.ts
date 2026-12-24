import { describe, expect, it } from 'vitest'
import { extractOpenRouterText } from '../openrouter'

describe('extractOpenRouterText', () => {
  it('reads string content and part arrays', () => {
    expect(extractOpenRouterText({ content: 'Hello — tell me about a project.' })).toMatch(/project/)
    expect(
      extractOpenRouterText({
        content: [{ type: 'text', text: 'Ask the first question.' }],
      })
    ).toMatch(/first question/)
  })

  it('does not leak free-text reasoning when content is null', () => {
    expect(
      extractOpenRouterText({ content: null, reasoning: 'Greet the candidate and ask about SQL.' }),
    ).toBe('')
    expect(
      extractOpenRouterText({
        content: null,
        reasoning: { text: 'Think step by step about the interview.' },
      }),
    ).toBe('')
  })

  it('allows reasoning only when it contains a JSON object and allowReasoningJson is set', () => {
    expect(
      extractOpenRouterText(
        {
          content: null,
          reasoning: 'Scratchpad…\n{"suggestion":"Led the robotics club"}\nDone.',
        },
        { allowReasoningJson: true },
      ),
    ).toMatch(/Led the robotics club/)
    expect(
      extractOpenRouterText(
        { content: null, reasoning: 'Greet the candidate and ask about SQL.' },
        { allowReasoningJson: true },
      ),
    ).toBe('')
  })
})
