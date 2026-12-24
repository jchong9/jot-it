import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { findChain } from '../../src/core/study/chain.ts'
import { findGaps } from '../../src/core/study/gaps.ts'
import { buildMap } from '../../src/core/study/map.ts'
import { buildDeck, progressOf } from '../../src/core/study/practice.ts'
import { readResults } from '../../src/core/sync/results.ts'

const root = join(import.meta.dirname, '../../samples')
const load = (course: string) => {
  const files = readdirSync(join(root, course))
  const notes = files.filter((f) => f.endsWith('.md')).map((f) => ({ name: f.slice(0, -3), text: readFileSync(join(root, course, f), 'utf8') }))
  const map = buildMap(notes, DEFAULT_MARKUP)
  const cards = [false, true].flatMap((reversed) => buildDeck(notes, DEFAULT_MARKUP, map, reversed).cards)
  const saved = join(root, course, 'practice.json')
  return { notes, map, cards, results: readResults(existsSync(saved) ? readFileSync(saved, 'utf8') : null) }
}

it.each(readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name))('%s has something for every screen', (course) => {
  const { notes, map, cards } = load(course)
  expect(findGaps(notes, DEFAULT_MARKUP).length).toBeGreaterThan(0)
  expect(map.connections.length).toBeGreaterThan(0)
  expect(cards.length).toBeGreaterThan(0)
})

it('has practice results that still match the notes, and show every color on the map', () => {
  const { cards, results } = load('CS 240 Data structures')
  const ids = new Set(cards.map((c) => c.id))
  expect(Object.keys(results).filter((id) => !ids.has(id))).toEqual([])
  expect(new Set([...progressOf(cards, results).values()].map((p) => p.standing))).toEqual(new Set(['missed', 'some', 'got', 'new']))
})

it('has the related concepts that its README suggests', () => {
  const { map } = load('CS 240 Data structures')
  const chain = (from: string, to: string) => findChain(map.connections, map.keyOf(from), map.keyOf(to))?.map((s) => s.to)
  expect(chain('AVL tree', 'Load factor')).toEqual(['binary search tree', 'linked list', 'chaining', 'collision', 'hash function', 'hash table', 'load factor'])
  expect(chain("Dijkstra's algorithm", 'Linked list')).toEqual(['priority queue', 'heap', 'binary search tree', 'linked list'])
  expect(chain('Big O', 'Heap')).toBeUndefined()
})
