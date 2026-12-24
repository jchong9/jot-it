import { describe, expect, it } from 'vitest'
import { newLectureHeading, parseLectures } from '../../src/core/parse/lectures.ts'
import { checkMarkup, classifyLine, DEFAULT_MARKUP, fencedLines, markLine, markupProblems, toggleMarker } from '../../src/core/parse/markup.ts'

describe('parseLectures', () => {
  it('finds every lecture in one long note', () => {
    const text = '# Lecture 1: Cells (2026-09-07)\nhi\n## Detail\n# Lecture 2: Membranes\n'
    expect(parseLectures(text)).toEqual([
      { line: 1, number: 1, title: 'Cells', date: '2026-09-07' },
      { line: 4, number: 2, title: 'Membranes', date: null },
    ])
  })
  it('accepts short forms and headings without a number', () => {
    expect(parseLectures('# Lec 3 - Transport\n# Review session').map((l) => [l.number, l.title]))
      .toEqual([[3, 'Transport'], [null, 'Review session']])
  })
  it('uses a readable title when only the number was typed', () => {
    expect(parseLectures('# Lecture 5: (2026-09-07)')[0]).toMatchObject({ number: 5, title: 'Lecture 5' })
  })
  it('ignores headings inside code blocks', () => {
    expect(parseLectures('```\n# comment\n```\n# Real')).toHaveLength(1)
  })
  it('returns nothing for a note without lecture headings', () => {
    expect(parseLectures('just text\n#hashtag')).toEqual([])
  })
})

describe('newLectureHeading', () => {
  it('continues from the highest number', () => {
    expect(newLectureHeading([3, null, 1], '2026-12-23')).toBe('# Lecture 4: Untitled (2026-12-23)')
  })
  it('starts at 1', () => {
    expect(newLectureHeading([], '2026-12-23')).toContain('Lecture 1:')
  })
})

describe('classifyLine', () => {
  it.each([
    ['Enzyme :: speeds up reactions', 'definition'],
    ['- Enzyme :: speeds up reactions', 'definition'],
    ['Enzyme ::', 'definition'],
    ['! Remember this', 'key'],
    ['- ! Remember this', 'key'],
    ['? Why', 'question'],
    ['? Why :: because', 'question'],
    ['std::vector is a type', null],
    ['![diagram](x.png)', null],
    ['Really?', null],
    ['', null],
  ])('%s', (line, kind) => expect(classifyLine(line, DEFAULT_MARKUP)).toBe(kind))
})

describe('toggleMarker', () => {
  it('adds, removes and swaps', () => {
    expect(toggleMarker('fact', 'key', DEFAULT_MARKUP)).toBe('! fact')
    expect(toggleMarker('! fact', 'key', DEFAULT_MARKUP)).toBe('fact')
    expect(toggleMarker('! fact', 'question', DEFAULT_MARKUP)).toBe('? fact')
  })
  it('keeps list bullets and indentation', () => {
    expect(toggleMarker('  - fact', 'key', DEFAULT_MARKUP)).toBe('  - ! fact')
  })
})

it('fencedLines covers the fences, and an unclosed block to the end', () => {
  expect([...fencedLines('a\n```js\nb\n```\nc\n~~~\nd')]).toEqual([2, 3, 4, 6, 7])
})

describe('markLine', () => {
  const marked = (line: string, markup = DEFAULT_MARKUP) =>
    markLine(line, markup).filter((m) => m.type !== 'symbol').map((m) => [m.type, line.slice(m.from, m.to)])
  const custom = {
    ...DEFAULT_MARKUP, definition: '=', key: 'KEY', question: 'Q:', linkOpen: '<', linkClose: '>', unfinished: ['fix me', '(?)'],
  }

  it.each([
    ['Non-competitive: ??? check the slides  ', [['gap', '??? check the slides']]],
    ['TODO: ask about Vmax', [['gap', 'TODO: ask about Vmax']]],
    ['a TBD b TODO c', [['gap', 'TBD b TODO c']]],
    ['Vmax :: TBD after lab', [['definition', 'Vmax'], ['gap', 'TBD after lab']]],
    ['see [[active site]] now', [['link', '[[active site]]']]],
    ['todo later', []],
    ['use `dp[[0]]` and `// TODO` here', []],
    ['matrix $[[1, 2]]$ ??? why', [['gap', '??? why']]],
    ['`map` :: applies `f :: a`', [['definition', '`map`']]],
    ['`a :: b` is a type', []],
    ['costs $5 ??? or $6', [['gap', '??? or $6']]],
    ['an unclosed ` tick ??? here', [['gap', '??? here']]],
    ['TODOS and METHODTODO', []],
  ])('%s', (line, expected) => expect(marked(line)).toEqual(expected))

  it('can ignore capitals', () => {
    const markup = { ...DEFAULT_MARKUP, ignoreCase: true }
    expect(marked('Todo later', markup)).toEqual([['gap', 'Todo later']])
    expect(marked('mastodon', markup)).toEqual([])
    expect(marked('key fact', { ...custom, ignoreCase: true })).toEqual([['key', 'fact']])
    expect(marked('key fact', custom)).toEqual([])
  })

  it('uses custom markers literally', () => {
    expect(marked('Enzyme = a <catalyst>', custom)).toEqual([['definition', 'Enzyme'], ['link', '<catalyst>']])
    expect(marked('- Q: why (?) ask', custom)).toEqual([['question', 'why (?) ask'], ['gap', '(?) ask']])
    expect(marked('Enzyme :: old style', custom)).toEqual([])
    expect(toggleMarker('- fact', 'key', custom)).toBe('- KEY fact')
    expect(toggleMarker('- KEY fact', 'question', custom)).toBe('- Q: fact')
    expect(toggleMarker('key fact', 'key', { ...custom, ignoreCase: true })).toBe('fact')
  })
})

describe('checkMarkup', () => {
  it('tidies valid markup', () => {
    expect(checkMarkup({ ...DEFAULT_MARKUP, key: ' !! ', unfinished: [' TODO ', '', 'TODO'] }))
      .toEqual({ ...DEFAULT_MARKUP, key: '!!', unfinished: ['TODO'] })
  })
  it.each([
    [{ key: '' }, /key point/i],
    [{ key: '?' }, /key points. Also used for questions/],
    [{ key: 'X', question: 'x' }, /Also used/],
    [{ key: '#' }, /heading/],
    [{ question: '-' }, /list/],
    [{ question: '1.' }, /list/],
    [{ definition: 'a\nb' }, /one line/i],
    [{ linkOpen: 'x'.repeat(21) }, /20/],
    [{ unfinished: 'TODO' }, /unfinished/i],
    [{ unfinished: ['!'] }, /Also used/],
    [{ ignoreCase: 'yes' }, /capitals/i],
  ])('rejects %j', (change, message) => {
    expect(() => checkMarkup({ ...DEFAULT_MARKUP, ...change })).toThrow(message)
  })
  it('names both sides of a clash', () => {
    expect(markupProblems({ ...DEFAULT_MARKUP, key: '?', definition: '' }))
      .toEqual({ definition: 'Enter a marker', key: 'Also used for questions', question: 'Also used for key points' })
    expect(markupProblems({ ...DEFAULT_MARKUP, linkOpen: '==', linkClose: '==' })).toEqual({})
  })
  it('allows no unfinished markers', () => {
    expect(checkMarkup({ ...DEFAULT_MARKUP, unfinished: [] }).unfinished).toEqual([])
  })
})
