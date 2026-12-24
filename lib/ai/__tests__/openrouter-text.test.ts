import { describe, expect, it } from 'vitest'
import { extractOpenRouterText } from '../openrouter'

describe('extractOpenRouterText', () => {
  it('reads string content, part arrays, and reasoning fallbacks', () => {
    expect(extractOpenRouterText({ content: 'Hello — tell me about a project.' })).toMatch(/project/)
    expect(
      extractOpenRouterText({
        content: [{ type: 'text', text: 'Ask the first question.' }],
      })
    ).toMatch(/first question/)
    expect(extractOpenRouterText({ content: null, reasoning: 'Greet the candidate and ask about SQL.' })).toMatch(
      /SQL/
    )
    expect(
      extractOpenRouterText({
        content: null,
        reasoning: { text: '{"scores":{"clarity":3}}' },
      }),
    ).toMatch(/clarity/)
  })
})
