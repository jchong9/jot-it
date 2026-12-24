import { describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { correct, highlight, searchNotes } from '../../src/core/study/search.ts'

const text = [
  '# Lecture 1: Hashing (2026-12-01)', 'chaining is simple', '- costs memory for lists', '', '## Resizing', '! Double when the load factor passes 0.7', '',
  'Load factor :: entries divided by [[bucket|slots]]', '', '```', 'def rehash(table):', '  pass', '```', '', '| | Café |', '| --- | --- |', '| Speed | O(1) |',
].join('\n')
const find = (query: string) => searchNotes([{ name: 'Notes', text }], query, DEFAULT_MARKUP)

describe('search', () => {
  it('puts the definition of the term first', () => {
    const found = find('load factor')
    expect(found.map((f) => [f.line, f.term])).toEqual([[8, true], [6, false]])
    expect(found[1]).toMatchObject({ kind: 'key', where: 'Lecture 1: Hashing, Resizing', lines: ['Double when the load factor passes 0.7'] })
  })
  it('needs every word, in any order, anywhere in the thought', () => {
    expect(find('memory chaining')).toMatchObject([{ line: 2, lines: ['chaining is simple', 'costs memory for lists'] }])
    expect(find('memory')).toMatchObject([{ line: 3, lead: 'chaining is simple', lines: ['costs memory for lists'] }])
    expect(find('memory zebra')).toEqual([])
  })
  it('counts the headings above', () => {
    expect(find('resizing double').map((f) => f.line)).toEqual([6])
    expect(find('resizing').map((f) => f.line)).toEqual([5])
  })
  it('finds part words, plurals, accents, symbols, code and tables', () => {
    expect(find('hash').map((f) => f.kind)).toEqual(['heading', 'code'])
    expect(find('factors').length).toBe(2)
    expect(find('cafe').map((f) => f.line)).toEqual([15])
    expect(find('o(1)')).toMatchObject([{ line: 17, lines: ['Speed, O(1)'] }])
    expect(find('  ')).toEqual([])
  })
  it('highlights what matched', () => {
    expect(highlight('Café tables', 'table cafe').filter((p) => p.hit).map((p) => p.text)).toEqual(['Café', 'table'])
    expect(highlight('a.b', '.')).toEqual([{ text: 'a', hit: false }, { text: '.', hit: true }, { text: 'b', hit: false }])
  })
})

describe('correcting typing mistakes', () => {
  const notes = [{ name: 'N', text: 'Binary search tree :: sorted\nbinary heaps and searches\nCafé hash' }]
  it.each([['binray serach', 'binary search'], ['biary tree', 'binary tree'], ['hassh', 'hash'], ['cafee', 'cafe']])('%s', (typed, meant) => {
    expect(correct(notes, typed)).toBe(meant)
  })
  it.each(['binary', 'zebra', 'tre', 'O(1)', 'has'])('leaves %s alone', (typed) => {
    expect(correct(notes, typed)).toBeNull()
  })
})
