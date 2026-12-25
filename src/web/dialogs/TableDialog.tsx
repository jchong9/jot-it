import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { addColumn, addRow, removeColumn, removeRow, setCell, type Table } from '../../core/parse/tables.ts'
import { ToolRow } from '../shell/ToolRow.tsx'
import { useModal } from './useModal.ts'

interface Props {
  table: Table
  /** Saves as you type. Returns a newer table if another device changed it meanwhile. */
  onChange: (table: Table) => Table | null
  onDone: (table: Table) => void
  onDelete: () => void
}

const COSTS = [
  ['O(1)', '$O(1)$'], ['O(log n)', '$O(\\log n)$'], ['O(n)', '$O(n)$'], ['O(n log n)', '$O(n \\log n)$'], ['O(n²)', '$O(n^2)$'], ['O(2ⁿ)', '$O(2^n)$'],
] as const

export function TableDialog({ table: initial, onChange, onDone, onDelete }: Props) {
  const ref = useModal()
  const [table, setTable] = useState(initial)
  const [at, setAt] = useState({ row: 0, column: 0 })
  const [notice, setNotice] = useState('')
  const [deleting, setDeleting] = useState(false)
  const latest = useRef(table)
  const finished = useRef(false)
  /** Runs as soon as the grid is redrawn, before the next key can arrive. */
  const afterDraw = useRef<(() => void) | null>(null)

  const cell = (row: number, column: number) =>
    ref.current?.querySelector<HTMLTextAreaElement>(`[data-cell="${row}-${column}"]`)

  useLayoutEffect(() => {
    afterDraw.current?.()
    afterDraw.current = null
  }, [table])

  useEffect(() => {
    cell(0, 0)?.focus()
  }, [])

  function change(next: Table, focus?: { row: number; column: number }) {
    const newer = onChange(next)
    latest.current = newer ?? next
    setTable(latest.current)
    setNotice(newer ? 'This table was just changed on another device. Here is that version.' : '')
    if (focus) {
      setAt(focus)
      afterDraw.current = () => cell(focus.row, focus.column)?.focus()
    }
  }

  /** Done, Escape and a phone's back gesture all end up here once. */
  function finish(remove = false) {
    if (finished.current) return
    finished.current = true
    ref.current?.close()
    if (remove) onDelete()
    else onDone(latest.current)
  }

  function next(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    const { row, column } = at
    if (column + 1 < table.align.length) cell(row, column + 1)?.focus()
    else if (row + 1 < table.rows.length) cell(row + 1, 0)?.focus()
    else change(addRow(table, row), { row: row + 1, column: 0 })
  }

  function insert(text: string) {
    const box = cell(at.row, at.column)
    if (!box) return
    const { selectionStart: start, selectionEnd: end, value } = box
    afterDraw.current = () => box.setSelectionRange(start + text.length, start + text.length)
    change(setCell(table, at.row, at.column, value.slice(0, start) + text + value.slice(end)))
  }

  const { row, column } = at
  const clamp = (t: Table) => ({ row: Math.min(row, t.rows.length - 1), column: Math.min(column, t.align.length - 1) })
  const shrink = (t: Table) => change(t, clamp(t))

  return (
    <dialog ref={ref} className="table-editor" onClose={() => finish()} aria-labelledby="table-title">
      <header>
        <h2 id="table-title">Table</h2>
        <button className="primary" onClick={() => finish()}>Done</button>
      </header>
      {notice && <p className="problem" role="alert">{notice}</p>}
      <div className="grid">
        <table>
          <tbody>
            {table.rows.map((cells, r) => (
              <tr key={r}>
                {cells.map((value, c) => (
                  <td key={c}>
                    <Cell
                      id={`${r}-${c}`} value={value} heading={r === 0}
                      label={`${r === 0 ? 'Heading' : `Row ${r}`}, column ${c + 1}`}
                      placeholder={r === 0 ? (c ? 'Heading' : '') : c ? '' : 'Label'}
                      onFocus={() => setAt({ row: r, column: c })} onKeyDown={next}
                      onChange={(text) => change(setCell(table, r, c, text))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Pressing these keeps the cell selected and a phone's keyboard open. */}
      <div className="table-tools" role="toolbar" aria-label="Table" onMouseDown={(e) => e.preventDefault()}>
        <ToolRow className="costs">
          {COSTS.map(([label, text]) => <button key={label} onClick={() => insert(text)}>{label}</button>)}
        </ToolRow>
        <ToolRow className="shape">
          <button onClick={() => change(addRow(table, row), { row: row + 1, column: 0 })}>Add row</button>
          <button onClick={() => change(addColumn(table, column), { row, column: column + 1 })}>Add column</button>
          <button disabled={table.rows.length === 1} onClick={() => shrink(removeRow(table, row))}>Remove row</button>
          <button disabled={table.align.length === 1} onClick={() => shrink(removeColumn(table, column))}>Remove column</button>
          <button className={deleting ? 'danger' : ''} onBlur={() => setDeleting(false)} onClick={() => (deleting ? finish(true) : setDeleting(true))}>
            {deleting ? 'Really delete?' : 'Delete table'}
          </button>
        </ToolRow>
      </div>
    </dialog>
  )
}

interface CellProps {
  id: string
  value: string
  heading: boolean
  label: string
  placeholder: string
  onFocus: () => void
  onKeyDown: (e: KeyboardEvent) => void
  onChange: (text: string) => void
}

/** Grows with its text, so long cells stay readable on a narrow screen. */
function Cell({ id, value, heading, label, onChange, ...rest }: CellProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    let width = -1
    const fit = () => {
      if (box.offsetWidth === width) return
      width = box.offsetWidth
      box.style.height = 'auto'
      box.style.height = `${box.scrollHeight}px`
    }
    fit()
    const resized = new ResizeObserver(fit) // it has no width until the dialog opens
    resized.observe(box)
    return () => resized.disconnect()
  }, [value])
  return (
    <textarea
      ref={ref} data-cell={id} rows={1} value={value} aria-label={label} enterKeyHint="next" className={heading ? 'heading' : ''}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} {...rest}
    />
  )
}
