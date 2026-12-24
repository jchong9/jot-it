import { describe, expect, it } from 'vitest'
import { fencedLines } from '../../src/core/parse/markup.ts'
import { addColumn, addRow, blankTable, findTables, removeColumn, removeRow, type Table, writeTable } from '../../src/core/parse/tables.ts'

const find = (text: string) => findTables(text, fencedLines(text))

describe('findTables', () => {
  it('reads headings, cells and alignment', () => {
    expect(find('intro\n| | Array | List |\n| --- | :-: | --: |\n| Lookup | $O(1)$ | $O(n)$ |\nafter')).toEqual([{
      from: 2, to: 4, indent: '', align: ['', 'center', 'right'],
      rows: [['', 'Array', 'List'], ['Lookup', '$O(1)$', '$O(n)$']],
    }])
  })
  it('accepts tables without outer bars, and uneven rows', () => {
    expect(find('a | b\n--- | ---\n1 | 2 | 3\n4 |')[0]!.rows).toEqual([['a', 'b'], ['1', '2'], ['4', '']])
  })
  it('finds several, and skips code and ordinary text', () => {
    expect(find('| a |\n| - |\n\n| b |\n| - |')).toHaveLength(2)
    expect(find('```\n| a |\n| - |\n```')).toEqual([])
    expect(find('a | b\nc | d')).toEqual([])
    expect(find('text\n---')).toEqual([])
    expect(find('| a | b |\n| - |')).toEqual([])
  })
})

describe('writeTable', () => {
  const same = (table: Table) => {
    const { rows, align } = find(writeTable(table))[0]!
    expect({ rows, align }).toEqual(table)
  }
  it('keeps every cell when written and read back', () => {
    same({ rows: [['', 'a|b', '`x || y`'], ['$|V| + |E|$', 'a \\\\ b', ''], ['', '', '']], align: ['left', 'center', ''] })
    same(blankTable())
    same({ rows: [['only']], align: [''] })
  })
  it('puts pasted line breaks on one line, and keeps double bars in formulas', () => {
    expect(writeTable({ rows: [['a\nb', '$\\|x\\|$']], align: ['', ''] })).toContain('| a b | $\\Vert x\\Vert $ |')
  })
  it('keeps indentation', () => {
    expect(writeTable({ rows: [['a']], align: [''] }, '  ')).toBe('  | a |\n  | --- |')
  })
})

it('adds and removes rows and columns', () => {
  const t: Table = { rows: [['a', 'b'], ['1', '2']], align: ['left', ''] }
  expect(addRow(t, 0).rows).toEqual([['a', 'b'], ['', ''], ['1', '2']])
  expect(addColumn(t, 0)).toEqual({ rows: [['a', '', 'b'], ['1', '', '2']], align: ['left', '', ''] })
  expect(removeRow(t, 0).rows).toEqual([['1', '2']])
  expect(removeColumn(t, 0)).toEqual({ rows: [['b'], ['2']], align: [''] })
  expect(removeColumn(removeColumn(t, 0), 0).align).toHaveLength(1)
})
