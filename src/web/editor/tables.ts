import { type EditorState, type Extension, StateEffect, StateField } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view'
import { fencedLines } from '../../core/parse/markup.ts'
import { blankTable, findTables, type PlacedTable, type Table, writeTable } from '../../core/parse/tables.ts'

const tablesIn = (state: EditorState) => {
  const text = state.doc.toString()
  return findTables(text, fencedLines(text))
}

/** The table open in the grid. `text` is what the grid last wrote there. */
interface Editing { from: number; to: number; indent: string; text: string }
const setEditing = StateEffect.define<Editing | null>()
const editing = StateField.define<Editing | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setEditing)) return e.value
    return value && { ...value, from: tr.changes.mapPos(value.from, 1), to: tr.changes.mapPos(value.to, -1) }
  },
})

class TableWidget extends WidgetType {
  private table: PlacedTable
  private source: string
  private open: (view: EditorView, at: number) => void

  constructor(table: PlacedTable, source: string, open: (view: EditorView, at: number) => void) {
    super()
    this.table = table
    this.source = source
    this.open = open
  }
  override eq(other: TableWidget) { return other.source === this.source }
  override get estimatedHeight() { return this.table.rows.length * 40 + 44 }
  override ignoreEvent() { return true }

  override toDOM(view: EditorView) {
    const box = document.createElement('div')
    box.className = 'table-preview'
    const table = box.appendChild(document.createElement('table'))
    this.table.rows.forEach((row, i) => {
      const tr = table.appendChild(document.createElement('tr'))
      row.forEach((cell, n) => {
        const td = tr.appendChild(document.createElement(i ? 'td' : 'th'))
        td.textContent = cell
        td.style.textAlign = this.table.align[n] || ''
      })
    })
    const button = box.appendChild(document.createElement('button'))
    button.type = 'button'
    button.textContent = 'Edit table'
    box.addEventListener('mousedown', (e) => e.preventDefault())
    box.addEventListener('click', () => this.open(view, view.posAtDOM(box)))
    if (this.source.includes('$')) {
      void import('./mathText.ts').then(({ drawMath }) => {
        for (const cell of table.querySelectorAll<HTMLElement>('th, td')) drawMath(cell)
        view.requestMeasure()
      })
    }
    return box
  }
}

/** Shows tables as tables. Moving the cursor into one shows its text, for editing by hand. */
export function tablePreviews(onOpen: (view: EditorView, at: number) => void): Extension {
  const draw = (state: EditorState): DecorationSet => {
    const { doc, selection } = state
    return Decoration.set(tablesIn(state).flatMap((table) => {
      const [from, to] = [doc.line(table.from).from, doc.line(table.to).to]
      const inside = selection.ranges.some((r) => (r.empty ? r.head > from && r.head <= to : r.from < to && r.to > from && !(r.from <= from && r.to >= to)))
      if (inside && !state.field(editing)) return []
      return [Decoration.replace({ widget: new TableWidget(table, state.sliceDoc(from, to), onOpen), block: true }).range(from, to)]
    }))
  }
  return [
    editing,
    StateField.define<DecorationSet>({
      create: draw,
      update: (value, tr) => (tr.docChanged || tr.selection || tr.effects.some((e) => e.is(setEditing)) ? draw(tr.state) : value),
      provide: (field) => EditorView.decorations.from(field),
    }),
  ]
}

/** Opens the table at a position for the grid to edit. */
export function openTable(view: EditorView, at: number): Table | null {
  const number = view.state.doc.lineAt(at).number
  const table = tablesIn(view.state).find((t) => t.from <= number && number <= t.to)
  if (!table) return null
  const [from, to] = [view.state.doc.line(table.from).from, view.state.doc.line(table.to).to]
  view.dispatch({ effects: setEditing.of({ from, to, indent: table.indent, text: view.state.sliceDoc(from, to) }) })
  return { rows: table.rows, align: table.align }
}

/** Adds an empty table below the cursor and opens it. */
export function newTable(view: EditorView): Table {
  const table = blankTable()
  const text = writeTable(table)
  const { doc, selection } = view.state
  const line = doc.lineAt(selection.main.head)
  const empty = !line.text.trim()
  const above = empty ? (line.number > 1 && doc.line(line.number - 1).text.trim() ? '\n' : '') : '\n\n'
  const at = empty ? line.from : line.to
  const from = at + above.length
  view.dispatch({
    changes: { from: at, to: line.to, insert: `${above}${text}\n` },
    selection: { anchor: from + text.length + 1 },
    effects: setEditing.of({ from, to: from + text.length, indent: '', text }),
  })
  return table
}

/** Writes the grid into the note. If the table was changed by syncing meanwhile, returns that version instead. */
export function updateTable(view: EditorView, table: Table): 'written' | Table | null {
  const now = view.state.field(editing)
  if (!now) return null
  if (view.state.sliceDoc(now.from, now.to) !== now.text) return openTable(view, now.from)
  const text = writeTable(table, now.indent)
  view.dispatch({
    changes: { from: now.from, to: now.to, insert: text },
    effects: setEditing.of({ ...now, to: now.from + text.length, text }),
  })
  return 'written'
}

/** Closes the grid, leaving the cursor on the line below the table. */
export function closeTable(view: EditorView, remove = false) {
  const now = view.state.field(editing)
  if (!now) return
  const { doc } = view.state
  if (remove) {
    const end = Math.min(doc.length, now.to + 1) // its line break too
    view.dispatch({ changes: { from: now.from, to: end }, selection: { anchor: now.from }, effects: setEditing.of(null) })
    return
  }
  const last = now.to === doc.length
  view.dispatch({
    changes: last ? { from: now.to, insert: '\n' } : [],
    selection: { anchor: now.to + 1 }, effects: setEditing.of(null), scrollIntoView: true,
  })
}
