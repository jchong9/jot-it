import { describe, expect, it } from 'vitest'
import { answerStart, fillGap, makeKeyPoint } from '../../src/core/edit/edits.ts'
import { DEFAULT_MARKUP, markLine } from '../../src/core/parse/markup.ts'
import { findGaps } from '../../src/core/study/gaps.ts'
import { buildOverview } from '../../src/core/study/overview.ts'
import { mergeCourseInfo, readCourseInfo, writeCourseInfo } from '../../src/core/sync/courseInfo.ts'

const gaps = (text: string, hints = false, markup = DEFAULT_MARKUP) =>
  findGaps([{ name: 'Notes', text }], markup).filter((g) => g.hint === hints).map((g) => [g.rule, g.line, g.text])

describe('findGaps', () => {
  it.each<[string, unknown[]]>([
    ['Inhibitors ??? check slides', [['unfinished', 1, 'Inhibitors ??? check slides']]],
    ['- ! TODO this', [['unfinished', 1, 'TODO this']]],
    ['| a | b |\n| - | - |\n| x | ??? |', [['unfinished', 3, 'x, ???']]],
    ['? Why primes', [['question', 1, 'Why primes']]],
    ['? Why primes ::', [['question', 1, 'Why primes ::']]],
    ['? Why primes :: fewer clashes', []],
    ['? Why primes\n- fewer clashes', []],
    ['? Why primes\n- ', [['question', 1, 'Why primes']]],
    ['? A\n- ? B\n  - answers B only', [['question', 1, 'A']]],
    ['? A\n- ? B\n  - b\n- answers A', []],
    ['Vmax ::', [['meaning', 1, 'Vmax']]],
    ['Vmax ::\n- top speed', []],
    ['uses [[bucket]]s, a [[Bucket]]\nand [[slot]]', [['undefined', 1, 'bucket'], ['undefined', 2, 'slot']]],
    ['[[bucket]]\nbucket :: a slot', []],
    ['# L\n## Empty\n## Full\nsome text here to read', [['empty', 2, 'Empty']]],
    ['# L\n## Has a part\n### Part\ntext', []],
    ['# Last', [['empty', 1, 'Last']]],
    ['It works because', [['dangling', 1, 'It works because']]],
    ['It works...', [['dangling', 1, 'It works...']]],
    ['It works because\n- it is fast', []],
  ])('%j', (text, expected) => expect(gaps(text)).toEqual(expected))

  it.each([
    'This gate is an AND', 'What it is', 'The one we started with', 'use `a or`', '$a \\ldots$', '```\nx = 1 # TODO\nif\n```', '$$\na ???\n$$',
    'Is this fine?', 'Plain finished thought.', '! Key point', '1. first and second', '## Pros and\ntext', '`[[0]]`', '---',
  ])('finds nothing wrong with %j', (text) => expect(gaps(text)).toEqual([]))

  it('offers hints separately', () => {
    expect(gaps('# Lecture 1: A\n## B\ntoo short\n# Lecture 4: C\nthis one has quite enough words', true))
      .toEqual([['short', 2, 'B'], ['missing-lecture', 4, 'Lecture 2'], ['missing-lecture', 4, 'Lecture 3']])
  })
  it('looks for definitions and lectures in every note', () => {
    const found = findGaps([{ name: 'A', text: '# Lecture 1: x\n[[Heap]] is a tree, as we said before' }, { name: 'B', text: '# Lecture 2: y\nheaps :: ordered trees' }], DEFAULT_MARKUP)
    expect(found.filter((g) => g.rule !== 'short')).toEqual([])
  })
  it('follows custom markers', () => {
    const custom = { ...DEFAULT_MARKUP, question: 'Q:', definition: '=', unfinished: ['fix'], ignoreCase: true }
    expect(gaps('q: why\nq: why = less work\nFIX this\n??? fine now', false, custom)).toEqual([['question', 1, 'why'], ['unfinished', 3, 'FIX this']])
  })
  it('keeps the same id when a line moves, and changes it when reworded', () => {
    const id = (text: string) => findGaps([{ name: 'N', text }], DEFAULT_MARKUP)[0]!.id
    expect(id('? Why  primes')).toBe(id('intro\n\n- ? why primes'))
    expect(id('? Why primes')).not.toBe(id('? Why not primes'))
  })
})

describe('buildOverview', () => {
  const build = (...texts: string[]) => buildOverview(texts.map((text, i) => ({ name: `N${i + 1}`, text })), DEFAULT_MARKUP)

  const keys = (text: string) => build(text).lectures[0]!.sections.flatMap((s) => s.points).filter((p) => p.kind === 'key').map((p) => p.text)

  it('sorts everything else by kind, once each', () => {
    const { lectures } = build('# Lecture 1: A\nplain\n- part\n? open\n? done :: yes\n? listed\n- one\nT :: meaning\n\n| a |\n| - |\n\n```\n! x\n```\n  - TODO y')
    expect(lectures[0]!.sections[0]!.points.map((p) => [p.kind, p.line, p.text, p.answer])).toEqual([
      ['other', 2, 'plain\n- part', null], ['question', 4, 'open', null], ['question', 5, 'done', 'yes'], ['question', 6, 'listed', '- one'],
      ['material', 10, '| a |\n| - |', null], ['material', 13, '```\n! x\n```', null], ['other', 16, 'TODO y', null],
    ])
  })
  it('groups key points by lecture and heading, in order', () => {
    const { lectures } = build('! loose\n# Lecture 1: A\n! one\n## H\ntext\n- ! two\n  - more\n## Unused\n# Lecture 2: B\nnothing', '! last')
    expect(lectures.map((l) => [l.title, l.sections.map((s) => [s.heading, s.points.filter((p) => p.kind === 'key').map((p) => p.text)])])).toEqual([
      ['N1', [[null, ['loose']]]],
      ['A', [[null, ['one']], ['H', ['two\n- more']]]],
      ['B', [[null, []]]],
      ['N2', [[null, ['last']]]],
    ])
  })
  it('shows a key point once, with its parts', () => {
    expect(keys('! big\n- ! small\n- other')).toEqual(['big\n- ! small\n- other'])
  })
  it('brings along what a key point introduces', () => {
    expect(keys('! Compare:\n\n| a |\n| - |\n')).toEqual(['Compare:\n\n| a |\n| - |'])
    expect(keys('! Compare\n\n| a |\n| - |\n')).toEqual(['Compare'])
    expect(keys('! Compare:\n\nplain')).toEqual(['Compare:'])
  })
  it('collects a glossary, keeping differing definitions', () => {
    const { glossary } = build('# Lecture 1: A\nTree :: connected\nArray :: a row\nEmpty ::', 'trees :: no cycles\narray :: a row')
    expect(glossary.map((g) => [g.name, g.meanings.map((m) => [m.text, m.lecture])])).toEqual([
      ['Array', [['a row', 'A']]], ['Tree', [['connected', 'A'], ['no cycles', 'N2']]],
    ])
  })
})

describe('filling gaps', () => {
  const fill = (text: string, value: string) => fillGap(text, findGaps([{ name: 'N', text }], DEFAULT_MARKUP)[0]!, value, DEFAULT_MARKUP)
  it.each([
    ['? Why\nnext', 'fewer clashes', '? Why\n- fewer clashes\nnext'],
    ['? Why\n- \nnext', 'a\n\n- b', '? Why\n- a\n- b\nnext'],
    ['- ? Why\n- next', 'a', '- ? Why\n  - a\n- next'],
    ['1. ? Why ::', 'a', '1. ? Why\n   - a'],
    ['Vmax ::\nnext', 'top speed\nof an enzyme', 'Vmax :: top speed\n- of an enzyme\nnext'],
    ['uses [[bucket]]s\n- more\nnext', 'a slot', 'uses [[bucket]]s\n- more\n\nbucket :: a slot\n\nnext'],
  ])('%j', (before, value, after) => {
    expect(fill(before, value)).toBe(after)
    expect(gaps(after)).toEqual([])
  })
  it('finds a line that moved, and refuses one that changed', () => {
    const gap = findGaps([{ name: 'N', text: '? Why' }], DEFAULT_MARKUP)[0]!
    expect(fillGap('new\n? Why', gap, 'a', DEFAULT_MARKUP)).toBe('new\n? Why\n- a')
    expect(() => fillGap('? Who', gap, 'a', DEFAULT_MARKUP)).toThrow('has changed')
    expect(() => fillGap('? Why', gap, ' \n', DEFAULT_MARKUP)).toThrow('Write something')
  })
  it('marks key points', () => {
    expect(makeKeyPoint('a\n- b\nc', 2, '- b', DEFAULT_MARKUP)).toBe('a\n- ! b\nc')
    expect(() => makeKeyPoint('a\nx', 2, '- b', DEFAULT_MARKUP)).toThrow('has changed')
  })
  it('indents answers under bullets', () => expect(['? a', '  - ? a', '1. ? a'].map(answerStart)).toEqual(['- ', '    - ', '   - ']))
  it('highlights only the question', () => {
    const line = '- ? Why :: because'
    expect(markLine(line, DEFAULT_MARKUP).map((m) => [m.type, line.slice(m.from, m.to)])).toEqual([['symbol', '?'], ['question', 'Why'], ['symbol', '::']])
  })
})

describe('course.json', () => {
  const file = (...dismissed: string[]) => writeCourseInfo({ dismissed })
  it('combines both devices', () => {
    expect(mergeCourseInfo(file('a', 'b'), file('a', 'b', 'c'), file('b', 'd'))).toBe(file('b', 'c', 'd'))
    expect(mergeCourseInfo(null, file('a'), file('b'))).toBe(file('a', 'b'))
  })
  it('survives damage', () => {
    for (const bad of ['{', '[]', 'null', '{"dismissed":5}']) expect(readCourseInfo(bad)).toEqual({ dismissed: [] })
  })
})
