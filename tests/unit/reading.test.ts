import { describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { forReading, readingBars } from '../../src/core/parse/reading.ts'

const read = (text: string) => forReading(text).text

describe('forReading', () => {
  it('separates thoughts, so they are not joined or absorbed into lists', () => {
    expect(read('one\ntwo\n- a\n- b\nthree')).toBe('one\n\ntwo\n\n- a\n- b\n\nthree')
  })
  it('never turns a line above dashes into a heading', () => {
    expect(read('text\n---')).toBe('text\n\n---')
  })
  it('leaves code, tables and formulas whole', () => {
    const code = '```js\na\n\n    b\n- c\n```'
    expect(read(`x\n${code}\ny`)).toBe(`x\n\n${code}\n\ny`)
    expect(read('| a | b |\n| - | - |\n| 1 | 2 |')).toBe('| a | b |\n| - | - |\n| 1 | 2 |')
    expect(read('$$\na\nb\n$$')).toBe('$$\na\nb\n$$')
    expect(read('$$x^2$$\nnext')).toBe('$$\nx^2\n$$\n\nnext')
  })
  it('keeps nesting, and removes extra indentation from a whole list', () => {
    expect(read('a\n- b\n  - c')).toBe('a\n\n- b\n  - c')
    expect(read('a\n    - b\n      - c')).toBe('a\n\n- b\n  - c')
    expect(read('a\n    more')).toBe('a\n\nmore')
  })
  it('maps every line back to the note', () => {
    const { text, source } = forReading('one\ntwo\n\n- a')
    expect(text.split('\n')).toHaveLength(source.length)
    expect(text.split('\n').map((l, i) => [l, source[i]]).filter(([l]) => l)).toEqual([['one', 1], ['two', 2], ['- a', 4]])
  })
})

it('readingBars joins whole blocks only', () => {
  expect(readingBars('! a\n- ? b\n  - c\n- d\nplain\n! alone', DEFAULT_MARKUP)).toEqual([{ kind: 'key', from: 1, to: 4 }])
})
