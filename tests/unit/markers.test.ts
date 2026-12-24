import { expect, it } from 'vitest'
import { classifyLine, DEFAULT_MARKUP, isUnfinished, markLine } from '../../src/core/parse/markup.ts'

it('allows markers made of any symbols', () => {
  for (const symbol of ['->', '--', '/', '=>', '(*)', '[x]', '\\', '|', '^', '&&', '#!']) {
    const markup = { ...DEFAULT_MARKUP, definition: symbol, unfinished: [`${symbol}${symbol}`], linkOpen: `<${symbol}`, linkClose: `${symbol}>` }
    expect(classifyLine(`Term ${symbol} meaning`, markup)).toBe('definition')
    expect(isUnfinished(`a ${symbol}${symbol} b`, markup)).toBe(true)
    expect(markLine(`see <${symbol}x${symbol}>`, markup).some((m) => m.type === 'link')).toBe(true)
  }
})
