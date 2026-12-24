import { describe, expect, it } from 'vitest'
import { parseBlocks, partOf } from '../../src/core/parse/blocks.ts'
import { conceptKey, findConcepts } from '../../src/core/parse/concepts.ts'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'

const blocks = (text: string) => parseBlocks(text, DEFAULT_MARKUP).map((b) => [b.kind, b.line, b.parts])

describe('parseBlocks', () => {
  it('includes the bullets under a sentence', () => {
    expect(blocks('! Enzymes are\n- reusable\n  - always\n- specific\nNext thought')).toEqual([['key', 1, [2, 3, 4]]])
  })
  it('ends at a blank line, a heading or plain text', () => {
    expect(blocks('! a\n- b\n\n- c')).toEqual([['key', 1, [2]]])
    expect(blocks('! a\n# b')).toEqual([['key', 1, []]])
    expect(blocks('! a\nb\n- c')).toEqual([['key', 1, []]])
  })
  it('includes indented text and numbered steps', () => {
    expect(blocks('? Why\n  more\n1. one\n2) two')).toEqual([['question', 1, [2, 3, 4]]])
  })
  it('gives a marked bullet only what is nested under it', () => {
    expect(blocks('- ! a\n  - b\n- c')).toEqual([['key', 1, [2]]])
  })
  it('lets a bullet have its own marker inside a larger note', () => {
    expect(blocks('Enzyme ::\n- ! a\n  - b\n- c')).toEqual([['definition', 1, [2, 3, 4]], ['key', 2, [3]]])
  })
  it('covers bullets under an unfinished thought', () => {
    expect(blocks('Inhibitors ??? look up\n- types')).toEqual([['gap', 1, [2]]])
  })
  it('ignores code blocks', () => {
    expect(blocks('! a\n```\n! b\n```\n- c')).toEqual([['key', 1, []]])
  })
  it('knows structure without any markers', () => {
    expect(partOf('- a', 'Sentence')).toBe(true)
    expect(partOf('- b', '- a')).toBe(false)
    expect(partOf('', 'Sentence')).toBe(false)
  })
})

describe('concepts', () => {
  it('come from definitions, with their bullets', () => {
    expect(findConcepts('Text\n**Enzyme** :: a protein that\n- is reusable\n  - always\n? Why :: because', DEFAULT_MARKUP))
      .toEqual([{ name: 'Enzyme', meaning: 'a protein that\n- is reusable\n  - always', line: 2 }])
  })
  it('can be named with code', () => {
    expect(findConcepts('`map` :: applies `f`', DEFAULT_MARKUP)).toEqual([{ name: 'map', meaning: 'applies `f`', line: 1 }])
  })
  it('allow the meaning to be only bullets, or missing', () => {
    expect(findConcepts('Enzyme ::\n- a\n\nVmax ::', DEFAULT_MARKUP).map((c) => c.meaning)).toEqual(['- a', ''])
  })
  it.each([
    ['Active  Site', 'active sites'], ['enzyme', 'Enzymes'], ['body', 'bodies'], ['box', 'boxes'],
  ])('%s matches %s', (a, b) => expect(conceptKey(a)).toBe(conceptKey(b)))
  it.each([['mass', 'mas'], ['analysis', 'analysi'], ['gas', 'ga'], ['ion', 'iron']])('%s does not match %s', (a, b) =>
    expect(conceptKey(a)).not.toBe(conceptKey(b)))
})
