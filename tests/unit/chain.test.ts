import { describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { findChain } from '../../src/core/study/chain.ts'
import { buildMap, type Connection } from '../../src/core/study/map.ts'

const join = (a: string, b: string, kind: Connection['kind'] = 'linked'): Connection => ({ a, b, kind, why: [] })
const names = (connections: Connection[], from: string, to: string) => findChain(connections, from, to)?.map((s) => `${s.from}>${s.to}`)

describe('how two concepts are related', () => {
  it('follows connections in either direction', () => {
    const all = [join('b', 'a'), join('b', 'c')]
    expect(names(all, 'a', 'c')).toEqual(['a>b', 'b>c'])
    expect(names(all, 'c', 'a')).toEqual(['c>b', 'b>a'])
  })
  it('takes the shortest way, even over links', () => {
    expect(names([join('a', 'b'), join('b', 'c'), join('a', 'c', 'mentioned')], 'a', 'c')).toEqual(['a>c'])
  })
  it('prefers links between ways of the same length', () => {
    const all = [join('a', 'x', 'mentioned'), join('x', 'c'), join('a', 'y'), join('y', 'c')]
    expect(names(all, 'a', 'c')).toEqual(['a>y', 'y>c'])
  })
  it('finds nothing between separate groups, or for a concept with no connections', () => {
    expect(findChain([join('a', 'b'), join('c', 'd')], 'a', 'd')).toBeNull()
    expect(findChain([join('a', 'b')], 'a', 'z')).toBeNull()
    expect(findChain([], 'a', 'b')).toBeNull()
  })
  it('gets past circles', () => {
    expect(names([join('a', 'b'), join('b', 'c'), join('c', 'a'), join('c', 'd')], 'a', 'd')).toEqual(['a>c', 'c>d'])
  })
  it('brings the lines that explain each step', () => {
    const map = buildMap([{ name: 'N', text: '# Lecture 1: A\nHeap :: a [[tree]]\nTree :: a [[graph]] without circles\nGraph :: dots and lines' }], DEFAULT_MARKUP)
    expect(findChain(map.connections, 'heap', 'graph')!.map((s) => s.connection.why[0]!.text)).toEqual(['Heap: a tree', 'Tree: a graph without circles'])
  })
  it('stays quick on a large course', () => {
    const all = Array.from({ length: 1500 }, (_, i) => join(`c${Math.floor(i / 3)}`, `c${i + 1}`))
    const start = performance.now()
    expect(findChain(all, 'c1500', 'c900')).not.toBeNull()
    expect(performance.now() - start).toBeLessThan(500)
  })
})
