import { describe, expect, it } from 'vitest'
import { addName } from '../../src/core/edit/edits.ts'
import { conceptKey, isShortFor, keysFor, longFor, splitName } from '../../src/core/parse/concepts.ts'
import { DEFAULT_MARKUP as M } from '../../src/core/parse/markup.ts'
import { findGaps } from '../../src/core/study/gaps.ts'
import { buildMap } from '../../src/core/study/map.ts'
import { buildOverview } from '../../src/core/study/overview.ts'
import { highlight, otherNames, searchNotes } from '../../src/core/study/search.ts'

const note = (text: string) => [{ name: 'Notes', text }]
const BST = 'Binary search tree (BST) :: left is smaller'

describe('short names', () => {
  it('come from the brackets, either way round', () => {
    expect(splitName('Binary search tree (BST)')).toMatchObject({ long: 'Binary search tree', short: 'BST' })
    expect(splitName('BSTs (binary search trees)')).toMatchObject({ long: 'binary search trees', short: 'BST' })
  })
  it.each(['Database (DB)', 'Internet protocol version 4 (IPv4)', 'Extensible markup language (XML)', 'Exclusive or (XOR)',
    'Cross-site scripting (XSS)', 'Input/output (I/O)', 'Secure hash algorithm 1 (SHA-1)', 'Directed acyclic graph (dag)', 'Operating system (OS)'])('%s', (name) => {
    expect(splitName(name).short).not.toBeNull()
  })
  it.each(['Stack (data structure)', 'Kernel (OS)', 'Process (OS)', 'O(n)', 'f(x)', 'Heap (min)', 'Tree (T)', 'Hash table', '(BST)', 'Cache (L1)'])('not in %s', (name) => {
    expect(splitName(name)).toMatchObject({ long: name, short: null })
  })
  it('mean the same concept as the long name', () => {
    const key = keysFor([{ name: 'Binary search tree (BST)' }])
    expect(new Set(['BST', 'bst', 'BSTs', 'binary search trees', 'Binary search tree (BST)'].map(key)).size).toBe(1)
    expect(conceptKey('CPUs')).toBe(conceptKey('CPU'))
  })
  it('stay with the first concept that uses them', () => {
    const key = keysFor([{ name: 'Minimum spanning tree (MST)' }, { name: 'Mean service time (MST)' }])
    expect(key('MST')).toBe('minimum spanning tree')
    expect(key('Mean service time')).toBe('mean service time')
  })
  it('satisfy links', () => {
    expect(findGaps(note(`${BST}\n\nuse a [[BST]] or [[binary search trees]] here`), M)).toEqual([])
  })
  it('make one glossary entry', () => {
    const { glossary } = buildOverview(note(`BST :: sorted tree\n\n${BST}`), M)
    expect(glossary.map((g) => [g.name, g.meanings.length])).toEqual([['Binary search tree (BST)', 2]])
  })
  it('make one concept on the map, found by either name', () => {
    const map = buildMap(note(`${BST}\nHeap :: a tree\nOperating system (OS) :: runs programs\n\na heap is not a bst\n\nBSTs and [[Heap]]s\n\nthe os of a heap`), M)
    expect(map.concepts.map((c) => c.name)).toEqual(['Binary search tree (BST)', 'Heap', 'Operating system (OS)'])
    expect(map.connections.map((c) => [c.a, c.kind, c.b, c.why.length])).toEqual([['heap', 'linked', 'binary search tree', 2]])
    expect(map.keyOf('BST')).toBe('binary search tree')
  })
  it('are found by searching either name', () => {
    const notes = note(`${BST}\n\ndelete from a BST\n\nbinary search trees are sorted\n\na substring\n\nthe costs`)
    const lines = (q: string) => searchNotes(notes, q, M).map((f) => f.line)
    expect(lines('bst')).toEqual([1, 3, 5])
    expect(lines('binary search tree')).toEqual([1, 3, 5])
    expect(lines('BSTs delete')).toEqual([3])
    expect(lines('search')).toEqual([1, 5])
    expect(highlight('delete from a BST', 'binary search tree', otherNames(notes, M)).filter((p) => p.hit).map((p) => p.text)).toEqual(['BST'])
  })
})

describe('adding a short name to a definition', () => {
  const text = '- **Binary search tree** :: sorted\nHeap :: x\n\nuse a [[BST]]'
  it('is offered for an undefined link that fits', () => {
    expect(findGaps(note(text), M)[0]).toMatchObject({ rule: 'undefined', concept: 'BST', long: { name: 'Binary search tree', note: 'Notes', line: 1 } })
    expect(longFor('Btree', [{ name: 'Binary search tree' }])).toBeUndefined()
    expect(longFor('BS', [{ name: 'Binary search tree' }, { name: 'Binary search' }])!.name).toBe('Binary search')
    expect(longFor('DAG', [{ name: 'Dijkstra’s algorithm' }, { name: 'Dijkstra algorithm' }])).toBeUndefined()
    expect(longFor('TC', [{ name: 'Theory of computation' }])!.name).toBe('Theory of computation')
  })
  it('settles the link', () => {
    const after = addName(text, 1, 'Binary search tree', 'BST', M)
    expect(after.split('\n')[0]).toBe('- **Binary search tree** (BST) :: sorted')
    expect(findGaps(note(after), M)).toEqual([])
  })
  it('refuses when the definition has moved', () => {
    expect(() => addName(text, 2, 'Binary search tree', 'BST', M)).toThrow('changed')
  })
  it('adds to names already there', () => {
    const add = (line: string, name: string, other: string) => addName(line, 1, name, other, M)
    expect(add('Hash table :: x', 'Hash table', 'hash map')).toBe('Hash table (aka hash map) :: x')
    expect(add('Hash table (aka hash map) :: x', 'Hash table (aka hash map)', 'dictionary')).toBe('Hash table (aka hash map, dictionary) :: x')
    expect(add('**Binary search tree (BST)** :: x', 'Binary search tree (BST)', 'sorted tree')).toBe('**Binary search tree (BST, aka sorted tree)** :: x')
    expect(add('Stack (data structure) :: x', 'Stack (data structure)', 'LIFO list')).toBe('Stack (data structure) (aka LIFO list) :: x')
    for (const bad of ['a, b', 'a (b)', ' ', 'x :: y']) expect(() => add('Hash table :: x', 'Hash table', bad)).toThrow()
  })
  it('does not fit letters out of order', () => {
    expect(isShortFor('TCP', 'Binary search tree')).toBe(false)
  })
})

describe('other names', () => {
  it.each([
    ['Hash table (aka hash map, dictionary)', 'Hash table', null, ['hash map', 'dictionary']],
    ['Binary search tree (BST, aka sorted tree)', 'Binary search tree', 'BST', ['BST', 'sorted tree']],
    ['Set (also called collection)', 'Set', null, ['collection']],
    ['Merge sort (a.k.a. MS)', 'Merge sort', 'MS', ['MS']],
    ['Stack (also used in recursion)', 'Stack (also used in recursion)', null, []],
    ['Tree (a, b)', 'Tree (a, b)', null, []],
  ])('%s', (name, long, short, others) => {
    expect(splitName(name)).toEqual({ long, short, others })
  })
  it('join concepts, even in a circle or a chain', () => {
    const key = keysFor([{ name: 'Hash table (aka hash map)' }, { name: 'Hash map (HM, aka hash table)' }])
    expect(new Set(['hash table', 'Hash maps', 'HM'].map(key))).toEqual(new Set(['hash table']))
  })
  const text = 'Hash table (aka hash map, dictionary) :: by key\nHash map :: Java’s name\nArray :: slots\n\na [[dictionary]] over an array\n\nthe hash maps resize'
  it('are one concept everywhere', () => {
    expect(findGaps(note(text), M)).toEqual([])
    const map = buildMap(note(text), M)
    expect(map.concepts.map((c) => [c.name, c.also, c.meanings.length, c.mentions.length])).toEqual([['Hash table', ['hash map', 'dictionary'].map((n) => (n === 'hash map' ? 'Hash map' : n)), 2, 2], ['Array', [], 1, 1]])
    expect(buildOverview(note(text), M).glossary.map((g) => g.name)).toEqual(['Array', 'Hash table (aka hash map, dictionary)'])
    expect(searchNotes(note(text), 'hash table', M).map((f) => f.line)).toEqual([1, 2, 5, 7])
    expect(searchNotes(note(text), 'dictionary', M).map((f) => f.line)).toEqual([1, 2, 5, 7])
  })
})
