import { describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { arrangeWeb } from '../../src/core/study/layout.ts'
import { buildMap } from '../../src/core/study/map.ts'

const map = (...texts: string[]) => buildMap(texts.map((text, i) => ({ name: `Note ${i + 1}`, text })), DEFAULT_MARKUP)
const lines = (m: ReturnType<typeof map>) => m.connections.map((c) => `${c.a} ${c.kind} ${c.b}`)

describe('the concept map', () => {
  it('connects a definition to what it links to and names', () => {
    const m = map('# Lecture 1: Hashing\nBucket :: one slot\nHash table :: an array of [[buckets]]\nChaining :: keeps a list in each bucket\n- used by hash tables')
    expect(lines(m)).toEqual(['hash table linked bucket', 'chaining mentioned bucket', 'chaining mentioned hash table'])
    expect(m.connections[2]!.why).toEqual([{ note: 'Note 1', line: 5, text: 'used by hash tables', lecture: 'Lecture 1: Hashing' }])
  })
  it('connects concepts named in the same thought, and links win', () => {
    expect(lines(map('Heap :: a\nTree :: b\n\nA heap is a kind of tree\n\n! [[Heap]]s are\n- always complete trees'))).toEqual(['heap linked tree'])
  })
  it('does not connect a list of everything', () => {
    const names = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']
    const m = map(`${names.map((n) => `${n} :: x`).join('\n')}\n\nExam covers ${names.join(', ')}`)
    expect(m.connections).toEqual([])
    expect(m.concepts[0]!.mentions).toHaveLength(1)
  })
  it('matches whole words, the longest name, and ignores code', () => {
    const m = map('Ion :: a\nTree :: b\nBinary tree :: c\nCache :: d\n\nThe function of a binary tree and caches, not `tree`\n\n```\nion tree\n```')
    expect(lines(m)).toEqual(['binary tree mentioned cach'])
  })
  it('does not take ordinary words for short capitalized names', () => {
    expect(lines(map('OR :: either\nGate :: circuit\n\na gate or two\n\nan OR gate'))).toEqual(['or mentioned gate'].map((x) => x))
    expect(map('OR :: either\nGate :: circuit\n\na gate or two').connections).toEqual([])
  })
  it('keeps linked concepts that were never defined, and both definitions of one defined twice', () => {
    const m = map('# Lecture 1: A\nHeap :: one', '# Lecture 2: B\nHeaps :: two [[sift down]]\n# Lecture 3: C')
    expect(m.concepts.map((c) => [c.name, c.meanings.length, c.home])).toEqual([['Heap', 2, 'Note 1:1'], ['sift down', 0, 'Note 2:1']])
    expect(m.lectures.map((l) => l.name)).toEqual(['Lecture 1: A', 'Lecture 2: B', 'Lecture 3: C'])
  })
  it('puts a concept in the lecture that defines it, even if named earlier', () => {
    const m = map('# Lecture 1: A\nsee [[heap]]\n# Lecture 2: B\nHeap :: tree')
    expect(m.concepts[0]!.home).toBe('Note 1:3')
  })
  it('allows any symbols in names', () => {
    expect(lines(map('B-tree :: wide\nC++ :: language\nDisk :: storage\n\nB-trees suit a disk\n\nC++ on disk'))).toEqual(['b-tree mentioned disk', 'c++ mentioned disk'])
  })
  it('reads your own markers', () => {
    const m = buildMap([{ name: 'N', text: 'Heap = a <tree>\nTree = b' }], { ...DEFAULT_MARKUP, definition: '=', linkOpen: '<', linkClose: '>' })
    expect(lines(m)).toEqual(['heap linked tree'])
  })
})

describe('arranging the web', () => {
  const boxes = Array.from({ length: 60 }, (_, i) => ({ w: 60 + (i % 5) * 25, h: 30 }))
  const joins = boxes.slice(1).map((_, i): [number, number] => [i + 1, Math.floor(i / 3)])
  const at = arrangeWeb(boxes, joins)
  it('never overlaps names, and repeats itself exactly', () => {
    at.forEach((a, i) => at.slice(i + 1).forEach((b, k) => {
      const j = i + 1 + k
      expect(Math.abs(a.x - b.x) >= (boxes[i]!.w + boxes[j]!.w) / 2 || Math.abs(a.y - b.y) >= 30).toBe(true)
    }))
    expect(arrangeWeb(boxes, joins)).toEqual(at)
  })
  it('puts connected concepts closer together', () => {
    const far = (i: number, j: number) => Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y)
    const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length
    const all = at.flatMap((_, i) => at.slice(i + 1).map((_, k) => far(i, i + 1 + k)))
    expect(mean(joins.map(([a, b]) => far(a, b)))).toBeLessThan(mean(all) * 0.5)
  })
})
