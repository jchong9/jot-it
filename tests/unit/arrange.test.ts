import { describe, expect, it } from 'vitest'
import { describeUnit, moveTargets, moveUnit } from '../../src/core/edit/arrange.ts'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { parseUnits, sectionEnd } from '../../src/core/parse/units.ts'

const units = (text: string) => parseUnits(text).units.map((u) => u.lines.join('\n'))

describe('parseUnits', () => {
  it('keeps each thought together with its parts', () => {
    expect(units('# L1\n! a\n- b\n  - c\nplain\n\n- x\n- y\n```\n# no\n\n```\n| a |\n| - |\n$$\nx\n$$\n$$y$$'))
      .toEqual(['# L1', '! a\n- b\n  - c', 'plain', '- x', '- y', '```\n# no\n\n```', '| a |\n| - |', '$$\nx\n$$', '$$y$$'])
  })
})

describe('moveUnit', () => {
  const note = '# L1\nintro\n## A\na1\na2\n## B\nb1\n\n# L2\nc1\n'
  const at = (text: string, name: string) => units(text).indexOf(name)

  it('moves a whole section', () => {
    expect(moveUnit(note, at(note, '## B'), at(note, '## A')).text).toBe('# L1\nintro\n\n## B\nb1\n\n## A\na1\na2\n\n# L2\nc1\n')
  })
  it('moves a lecture with everything in it', () => {
    expect(moveUnit(note, at(note, '# L2'), 0).text).toBe('# L2\nc1\n\n# L1\nintro\n## A\na1\na2\n## B\nb1\n')
  })
  it('moves one thought into another section', () => {
    const { text, index } = moveUnit(note, at(note, 'a1'), at(note, 'c1'))
    expect(text).toBe('# L1\nintro\n## A\na2\n## B\nb1\n\n# L2\na1\nc1\n')
    expect(units(text)[index]).toBe('a1')
  })
  it('keeps a list from joining the thought above it', () => {
    expect(moveUnit('! key\nplain\n\n- x', 2, 1).text).toBe('! key\n\n- x\n\nplain')
  })
  it('only offers places that keep other notes where they belong', () => {
    const { units: u } = parseUnits(note)
    // ## B can go before ## A, or to the end of L2; not above "intro", into A, or above L1.
    expect(moveTargets(u, at(note, '## B'))).toEqual([2, u.length])
    expect(moveTargets(u, at(note, 'a1'))).not.toContain(0)
    expect(moveTargets(u, 0)).toEqual([u.length])
  })
  it('ignores an impossible move', () => {
    expect(moveUnit(note, 0, 3)).toEqual({ text: note, index: 0 })
  })

  it('never loses, merges or splits anything, over thousands of random moves', () => {
    const pieces = ['# L', '## H', '### S', 'plain', '! key\n- p\n  - q', '? why', '- x', '- y\n  more', '1. one', '  odd indent', 'T :: m\n1. s',
      '```\n# c\n\n- d\n```', '| a | b |\n| - | - |\n| 1 | 2 |', '$$\nz\n$$', '$$w$$', '> quote', 'a | b', '![i](images/i.png)', '#']
    let seed = 7
    const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n }
    let moves = 0
    for (let round = 0; round < 1500; round++) {
      let text = Array.from({ length: 2 + random(9) }, () => pieces[random(pieces.length)] + '\n'.repeat(random(3))).join('\n')
      for (let step = 0; step < 3; step++) {
        const before = parseUnits(text).units
        const index = random(before.length)
        const targets = moveTargets(before, index)
        if (!targets.length) continue
        const target = targets[random(targets.length)]!
        const end = sectionEnd(before, index)
        const names = before.map((u) => u.lines.join('\n'))
        const expected = [...names.slice(0, index), ...names.slice(end)]
        expected.splice(target > index ? target - (end - index) : target, 0, ...names.slice(index, end))
        const moved = moveUnit(text, index, target)
        expect(units(moved.text), JSON.stringify({ text, index, target })).toEqual(expected)
        text = moved.text
        moves++
      }
    }
    expect(moves).toBeGreaterThan(2000)
  })
})

it.each([
  ['# Lecture 1: Cells (2026-09-07)', 'Lecture 1: Cells', null], ['! Big idea\n- a', 'Big idea', 'key'], ['- ? Why', 'Why', 'question'],
  ['T :: m', 'T :: m', 'definition'], ['TODO this', 'TODO this', 'gap'], ['```python\nx\n```', 'Code: python', null],
  ['| | A |\n| - | - |', 'Table: A', null], ['$$\nx^2\n$$', 'Formula: x^2', null], ['![tree](images/a.png)', 'Image: tree', null],
])('describes %j', (text, label, mark) => {
  expect(describeUnit(parseUnits(text).units[0]!, DEFAULT_MARKUP)).toMatchObject({ label, mark })
})
