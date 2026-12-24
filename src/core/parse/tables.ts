export type Align = '' | 'left' | 'center' | 'right'

/** The first row holds the headings. Every row has the same number of cells. */
export interface Table { rows: string[][]; align: Align[] }

export interface PlacedTable extends Table {
  /** 1-based, inclusive */
  from: number
  to: number
  indent: string
}

const DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

/** Splits a row at its | marks, except those written as \| */
function splitRow(line: string): string[] {
  const cells = ['']
  const text = line.trim()
  for (let i = 0; i < text.length; i++) {
    const [char, next] = [text[i]!, text[i + 1]]
    if (char === '\\' && next === '|') { cells[cells.length - 1] += '|'; i++ }
    else if (char === '\\' && next === '\\') { cells[cells.length - 1] += '\\\\'; i++ }
    else if (char === '|') cells.push('')
    else cells[cells.length - 1] += char
  }
  if (text.startsWith('|')) cells.shift()
  if (cells.length > 1 && !cells.at(-1)!.trim()) cells.pop()
  return cells.map((c) => c.trim())
}

const hasPipe = (line: string) => /(?:^|[^\\])\|/.test(line)

export function findTables(text: string, fenced: Set<number>): PlacedTable[] {
  const lines = text.split('\n')
  const found: PlacedTable[] = []
  for (let i = 0; i + 1 < lines.length; i++) {
    const [head, divider] = [lines[i]!, lines[i + 1]!]
    if (fenced.has(i + 1) || !hasPipe(head) || !hasPipe(divider) || !DIVIDER.test(divider)) continue
    const headings = splitRow(head)
    const marks = splitRow(divider)
    if (headings.length !== marks.length) continue
    let end = i + 2
    while (end < lines.length && lines[end]!.trim() && hasPipe(lines[end]!) && !fenced.has(end + 1)) end++
    const body = lines.slice(i + 2, end).map((line) => {
      const cells = splitRow(line)
      return headings.map((_, n) => cells[n] ?? '')
    })
    found.push({
      from: i + 1, to: end, indent: /^\s*/.exec(head)![0], rows: [headings, ...body],
      align: marks.map((m) => (m.startsWith(':') ? (m.endsWith(':') && m.length > 1 ? 'center' : 'left') : m.endsWith(':') ? 'right' : '')),
    })
    i = end - 1
  }
  return found
}

function writeCell(cell: string): string {
  const escape = (text: string, bars: string) =>
    text.replace(/\\[\\|]|\|/g, (m) => (m === '\\\\' ? m : m === '\\|' ? bars : '\\|'))
  return cell.replace(/\s+/g, ' ').trim()
    .split(/(\$[^$]+\$)/)
    // Inside a formula \| means a double bar, which a table can only hold under its other name.
    .map((part, i) => escape(part, i % 2 ? '\\Vert ' : '\\|'))
    .join('')
}

export function writeTable({ rows, align }: Table, indent = ''): string {
  const row = (cells: string[]) => `${indent}| ${cells.join(' | ')} |`
  const marks = { '': '---', left: ':---', center: ':---:', right: '---:' }
  const [head, ...body] = rows.map((cells) => cells.map(writeCell))
  return [row(head!), row(align.map((a) => marks[a])), ...body.map(row)].join('\n')
}

export const blankTable = (rows = 3, columns = 3): Table => ({
  rows: Array.from({ length: rows }, () => Array<string>(columns).fill('')),
  align: Array<Align>(columns).fill(''),
})
export const isBlank = (table: Table) => table.rows.every((row) => row.every((cell) => !cell.trim()))

export const addRow = (t: Table, after: number): Table =>
  ({ ...t, rows: t.rows.toSpliced(after + 1, 0, t.align.map(() => '')) })
export const addColumn = (t: Table, after: number): Table =>
  ({ rows: t.rows.map((r) => r.toSpliced(after + 1, 0, '')), align: t.align.toSpliced(after + 1, 0, '') })
export const removeRow = (t: Table, row: number): Table =>
  (t.rows.length > 1 ? { ...t, rows: t.rows.toSpliced(row, 1) } : t)
export const removeColumn = (t: Table, column: number): Table =>
  (t.align.length > 1 ? { rows: t.rows.map((r) => r.toSpliced(column, 1)), align: t.align.toSpliced(column, 1) } : t)
export const setCell = (t: Table, row: number, column: number, value: string): Table =>
  ({ ...t, rows: t.rows.with(row, t.rows[row]!.with(column, value)) })
