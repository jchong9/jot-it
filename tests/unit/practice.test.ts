import { describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP, type Markup } from '../../src/core/parse/markup.ts'
import { buildMap } from '../../src/core/study/map.ts'
import { buildDeck, type Card, inScope, nextRound, progressOf } from '../../src/core/study/practice.ts'
import { mergeResults, readResults, type Results, writeResults } from '../../src/core/sync/results.ts'

const deck = (text: string | Record<string, string>, reversed = false, markup: Markup = DEFAULT_MARKUP) => {
  const notes = Object.entries(typeof text === 'string' ? { Notes: text } : text).map(([name, text]) => ({ name, text }))
  const map = buildMap(notes, markup)
  return { ...buildDeck(notes, markup, map, reversed), map }
}
const brief = (cards: Card[]) => cards.map((c) => [c.kind, c.prompt, c.answers.map((a) => a.text)])
const B = '\\_\\_\\_\\_\\_\\_'

describe('cards', () => {
  it('come from definitions, answered questions and key points naming a concept', () => {
    const { cards, unnamed, waiting } = deck([
      '# Lecture 1: Hashing', 'Hash table :: maps keys to values', '- uses an array', '',
      '? Why primes', '- fewer clashes', '? Why sort :: to search faster', '? Still open', '',
      '! A [[hash table]] is fast when half empty', '! Exam is on Friday', '', 'plain notes'].join('\n'))
    expect(brief(cards)).toEqual([
      ['term', 'Hash table', ['maps keys to values\n- uses an array']],
      ['question', 'Why primes', ['- fewer clashes']],
      ['question', 'Why sort', ['to search faster']],
      ['blank', `A ${B} is fast when half empty`, ['A [[hash table]] is fast when half empty']],
    ])
    expect(unnamed).toEqual([{ note: 'Notes', line: 11, text: 'Exam is on Friday' }])
    expect(waiting).toBe(1)
    expect(cards[0]!.answers[0]).toMatchObject({ line: 2, lecture: { name: 'Lecture 1: Hashing' } })
  })

  it('leave out what is unfinished, but not for one unfinished bullet', () => {
    const { cards, waiting } = deck('Heap ::\n\nTree :: ???\n\nGraph :: nodes and edges\n- TODO example\n\n? Why :: TBD\n\n! A graph is ???')
    expect(cards.map((c) => c.name)).toEqual(['Graph'])
    expect(waiting).toBe(4)
  })

  it('hide every name of the answer, and never give it away in a link', () => {
    const text = 'Hash table (aka hash map) :: a hash map stores [[key]]s\nKey :: a name\n! Hash tables beat lists; a hash map needs a [[key]]\n! `hash table` and a hash table differ'
    expect(brief(deck(text, true).cards)).toEqual([
      ['term', `a ${B} stores keys`, ['a hash map stores [[key]]s']],
      ['term', 'a name', ['a name']],
      ['blank', `Hash tables beat lists; a hash map needs a ${B}`, ['Hash tables beat lists; a hash map needs a [[key]]']],
      ['blank', `\`hash table\` and a ${B} differ`, ['`hash table` and a hash table differ']],
    ])
    expect(brief(deck('Hash table (aka hash map) :: x\n! Hash tables beat lists, so a hash map wins').cards)[1]![1]).toBe(`${B} beat lists, so a ${B} wins`)
  })

  it('skip a blank with nothing around it', () => {
    expect(deck('Heap :: a tree\n! [[Heap]]').unnamed).toHaveLength(1)
  })

  it('join a term defined twice, and the table a line points to', () => {
    const { cards } = deck({ A: 'Tree :: no cycles', B: 'Trees :: a connected graph\n\n! Compare a tree:\n\n| a | b |\n| --- | --- |\n| 1 | 2 |' })
    expect(cards[0]!.answers.map((a) => [a.note, a.text])).toEqual([['A', 'no cycles'], ['B', 'a connected graph']])
    expect(cards[1]!.prompt).toBe(`Compare a ${B}:\n\n| a | b |\n| --- | --- |\n| 1 | 2 |`)
    expect(deck({ A: 'Tree :: no cycles', B: 'Tree :: connected' }, true).cards[0]!.prompt).toBe('no cycles\n\nconnected')
  })

  it('ignore marks inside code and formulas', () => {
    expect(deck('```\nA :: b\n! x\n```\n\n$$\nB :: c\n$$\n\n! the B tree is nice').cards).toEqual([])
  })

  it('make a card for a question inside another thought', () => {
    expect(brief(deck('Heap :: a tree\n- ? Which kind :: complete').cards)).toContainEqual(['question', 'Which kind', ['complete']])
  })

  it('follow your own markup', () => {
    const markup = { ...DEFAULT_MARKUP, definition: '=', key: 'KEY', question: 'Q', linkOpen: '<<', linkClose: '>>', unfinished: ['fixme'], ignoreCase: true }
    expect(brief(deck('Heap = a tree\nq why = speed\nkey a <<heap>> is full\nStack = FIXME', false, markup).cards)).toEqual([
      ['term', 'Heap', ['a tree']], ['question', 'why', ['speed']], ['blank', `a ${B} is full`, ['a <<heap>> is full']]])
  })

  it('keep their history when moved or linked, and lose it when reworded', () => {
    const id = (text: string) => deck(text).cards[0]!.id
    const first = id('? Why hash :: speed of a heap')
    expect(id('intro\n\n- ? why  hash :: speed of a [[heap]]')).toBe(first)
    expect(id('? Why hash :: speed')).not.toBe(first)
    expect(deck('? Why hash :: speed').cards[0]!.key).toBe(deck('? Why hash :: other').cards[0]!.key)
    expect(deck('A b :: c', true).cards[0]!.id).not.toBe(id('A b :: c'))
  })
})

describe('choosing what to practice', () => {
  const { cards, map } = deck('# Lecture 1: A\nHeap :: a [[tree]]\n? What is a heap for :: queues\n# Lecture 2: B\nTree :: no cycles\nStack :: last in, first out\n? What is a stack for :: undo')
  const names = (scope: string) => inScope(cards, scope, map).map((c) => c.prompt)
  it('by lecture', () => expect(names('lecture:Notes:4')).toEqual(['Tree', 'Stack', 'What is a stack for']))
  it('by a concept and its neighbors', () => {
    expect(names('concept:heap')).toEqual(['Heap', 'What is a heap for', 'Tree'])
    expect(names('concept:stack')).toEqual(['Stack', 'What is a stack for'])
  })
  it('or everything', () => expect(names('')).toHaveLength(5))
})

describe('order', () => {
  const { cards } = deck(Array.from({ length: 30 }, (_, i) => `T${i} :: m${i}`).join('\n'))
  const mark = (n: number, got: boolean, day: number): Results => ({ [cards[n]!.id]: { got, at: `2026-12-${day}T10:00:00.000Z` } })
  it('is missed, then new, then longest ago', () => {
    const results = { ...mark(0, true, 12), ...mark(1, true, 10), ...mark(7, false, 13), ...mark(9, false, 11) }
    const all = nextRound(cards, results, 's', 99).map((c) => c.name)
    expect(all.slice(0, 2).sort()).toEqual(['T7', 'T9'])
    expect(all.slice(2, 5)).toEqual(['T2', 'T3', 'T4'])
    expect(all.slice(-2).sort()).toEqual(['T0', 'T1'])
    expect(nextRound(cards, results, 's')).toHaveLength(20)
    expect(nextRound(cards, results, 's', 1)[0]!.name).toBe('T9')
    expect(nextRound([cards[0]!, cards[1]!], results, 's', 1)[0]!.name).toBe('T1')
  })
  it('reaches every card before repeating one', () => {
    let results: Results = {}
    const seen = new Set<string>()
    for (let r = 0; r < 3; r++) nextRound(cards, results, `${r}`, 10).forEach((c, i) => { seen.add(c.id); results = { ...results, [c.id]: { got: true, at: `2026-12-1${r}T10:00:0${i}.000Z` } } })
    expect(seen.size).toBe(30)
  })
})

describe('practice.json', () => {
  const early = { got: true, at: '2026-12-01T10:00:00.000Z' }
  const late = { got: false, at: '2026-12-02T10:00:00.000Z' }
  it('keeps the latest result for each card, whichever side has it', () => {
    expect(mergeResults({ a: early, b: late }, { a: late, b: early, c: early })).toEqual({ a: late, b: late, c: early })
    const tie = { a: { ...early, got: false } }
    expect(mergeResults({ a: early }, tie)).toEqual(mergeResults(tie, { a: early }))
    expect(writeResults({ b: late, a: early })).toBe(writeResults({ a: early, b: late }))
    expect(readResults(writeResults({ a: early }))).toEqual({ a: early })
  })
  it('survives damage', () => {
    for (const bad of ['', '{', 'null', '[]', '{"results":5}', '{"results":{"a":null,"b":{"got":1,"at":"x"},"c":{"got":true,"at":"x"}}}']) expect(readResults(bad)).toEqual({})
    expect(readResults(null)).toEqual({})
  })
})

describe('how well each concept is known', () => {
  const text = 'Heap :: a tree\nQueue :: first in, first out\nStack :: last in, first out\n\n! A [[heap]] is always complete\n\n? Why use a heap :: fast minimum'
  const both = (t = text) => [...deck(t).cards, ...deck(t, true).cards]
  const at = (day: number) => `2026-01-0${day}T00:00:00.000Z`
  const id = (kind: string, name: string | null = null, t = text) => both(t).find((c) => c.key.startsWith(kind) && (name === null || c.name === name))!.id

  it('counts each card once, whichever way a definition is asked', () => {
    const progress = progressOf(both(), {})
    expect(progress.get('heap')).toEqual({ standing: 'new', got: 0, missed: 0, total: 3, at: '' })
    expect(progress.get('stack')!.total).toBe(1)
  })

  it('goes from new to partly done to got, and any missed card shows', () => {
    const results: Results = { [id('term:', 'Heap')]: { got: true, at: at(1) } }
    const heap = () => progressOf(both(), results).get('heap')!
    expect(heap()).toEqual({ standing: 'some', got: 1, missed: 0, total: 3, at: at(1) })
    results[id('question')] = { got: false, at: at(2) }
    expect(heap()).toMatchObject({ standing: 'missed', missed: 1, at: at(2) })
    results[id('question')] = { got: true, at: at(3) }
    results[id('blank')] = { got: true, at: at(3) }
    expect(heap()).toMatchObject({ standing: 'got', got: 3 })
    expect(progressOf(both(), results).get('queue')!.standing).toBe('new')
  })

  it('goes by the latest result when a definition was asked both ways', () => {
    const [one, two] = [id('term:', 'Queue'), id('term-reversed:', 'Queue')]
    const standing = (results: Results) => progressOf(both(), results).get('queue')!.standing
    expect(standing({ [one]: { got: true, at: at(1) }, [two]: { got: false, at: at(2) } })).toBe('missed')
    expect(standing({ [one]: { got: true, at: at(3) }, [two]: { got: false, at: at(2) } })).toBe('got')
  })

  it('is new again once the definition is reworded', () => {
    const results = { [id('term:', 'Stack')]: { got: true, at: at(1) } }
    expect(progressOf(both(), results).get('stack')!.standing).toBe('got')
    expect(progressOf(both(text.replace('last in, first out', 'a pile')), results).get('stack')!.standing).toBe('new')
  })
})
