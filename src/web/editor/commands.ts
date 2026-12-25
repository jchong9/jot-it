import { startCompletion } from '@codemirror/autocomplete'
import { EditorSelection } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { definitionSpot } from '../../core/edit/edits.ts'
import { partOf } from '../../core/parse/blocks.ts'
import { classifyLine, isUnfinished, markLine, toggleMarker } from '../../core/parse/markup.ts'
import { markupFacet } from './analysis.ts'
import { linkAt } from './applied.ts'

export function markLines(view: EditorView, kind: 'key' | 'question') {
  const { state } = view
  const seen = new Set<number>()
  const changes = state.selection.ranges.flatMap((range) => {
    let owner = ''
    const out: { from: number; to: number; insert: string }[] = []
    for (let n = state.doc.lineAt(range.from).number; n <= state.doc.lineAt(range.to).number; n++) {
      const line = state.doc.line(n)
      if (seen.has(n) || (!line.text.trim() && !range.empty)) continue
      // Bullets under a selected sentence are already part of it.
      if (owner && partOf(line.text, owner)) continue
      owner = line.text
      seen.add(n)
      out.push({ from: line.from, to: line.to, insert: toggleMarker(line.text, kind, state.facet(markupFacet)) })
    }
    return out
  })
  // Keep the cursor the same distance from the end of its line.
  const head = state.selection.main.head
  const line = state.doc.lineAt(head)
  const set = state.changes(changes)
  const end = set.mapPos(line.to, 1)
  const newLine = set.apply(state.doc).lineAt(end)
  view.dispatch({ changes: set, selection: { anchor: Math.max(newLine.from, end - (line.to - head)) } })
  view.focus()
  return true
}

/** Says that the line needs more work, or takes that back. */
export function markUnfinished(view: EditorView) {
  const markup = view.state.facet(markupFacet)
  const line = view.state.doc.lineAt(view.state.selection.main.head)
  if (isUnfinished(line.text, markup)) {
    const found = markLine(line.text, markup).find((m) => m.type === 'gap')!
    const marker = markup.unfinished
      .filter((m) => line.text.slice(found.from, found.from + m.length).toLowerCase() === m.toLowerCase())
      .sort((a, b) => b.length - a.length)[0]!
    const before = line.text.slice(0, found.from)
    const after = line.text.slice(found.from + marker.length)
    // One space is enough where the marker was.
    const from = /\S\s$/.test(before) && (/^\s/.test(after) || !after) ? found.from - 1 : found.from
    view.dispatch({ changes: { from: line.from + from, to: line.from + found.from + marker.length } })
  } else {
    const text = `${line.text && !/\s$/.test(line.text) ? ' ' : ''}${markup.unfinished[0]} `
    view.dispatch({ changes: { from: line.to, insert: text }, selection: { anchor: line.to + text.length } })
  }
  view.focus()
}

/** Makes the line a section heading, or a plain line again. Lecture headings are left alone. */
export function toggleHeading(view: EditorView) {
  const { doc, selection } = view.state
  const line = doc.lineAt(selection.main.head)
  const found = /^(#{1,6})\s+/.exec(line.text)
  if (found?.[1] !== '#') {
    const marks = found ? '' : '## '
    // A heading isn't a list item, so any bullet goes.
    const old = found?.[0] ?? /^\s*(?:(?:[-*+]|\d+[.)])\s+)?/.exec(line.text)![0]
    const fromEnd = Math.min(line.to - selection.main.head, line.length - old.length)
    view.dispatch({
      changes: { from: line.from, to: line.from + old.length, insert: marks },
      selection: { anchor: line.to - old.length + marks.length - fromEnd },
    })
  }
  view.focus()
}

/** Starts a definition on a line of its own, below the thought at `number`. */
export function defineBelow(view: EditorView, number: number, name: string) {
  const { at, tight } = definitionSpot(view.state.doc.toString(), number)
  const insert = `\n\n${name} ${view.state.facet(markupFacet).definition} `
  view.dispatch({
    changes: { from: at, insert: tight ? `${insert}\n` : insert },
    selection: { anchor: at + insert.length },
    effects: EditorView.scrollIntoView(at + insert.length, { y: 'center' }),
  })
  view.focus()
}

/** Makes the line a definition, or takes the marker out and leaves the cursor there, so pressing again puts it back. */
export function toggleDefinition(view: EditorView) {
  const { state } = view
  const markup = state.facet(markupFacet)
  const { from, to } = state.selection.main
  const line = state.doc.lineAt(from)
  if (classifyLine(line.text, markup) === 'definition') {
    const marks = markLine(line.text, markup)
    const start = line.from + marks.find((m) => m.type === 'definition')!.to
    const marker = line.from + marks.find((m) => m.type === 'symbol')!.to
    const end = marker + /^\s*/.exec(state.sliceDoc(marker, line.to))![0].length
    view.dispatch({ changes: { from: start, to: end, insert: ' ' }, selection: { anchor: start + 1 } })
  } else {
    const at = Math.min(to, line.to) // with several lines selected, the first holds the term
    const before = state.sliceDoc(line.from, at)
    const insert = before.trim() ? `${/\s$/.test(before) ? '' : ' '}${markup.definition} ` : `Term ${markup.definition} `
    const skip = /^\s*/.exec(state.sliceDoc(at, line.to))![0].length
    view.dispatch({
      changes: { from: at, to: at + skip, insert },
      selection: before.trim() ? { anchor: at + insert.length } : { anchor: at, head: at + 4 },
    })
  }
  view.focus()
  return true
}

/** Links the selected text or starts a link, or turns the link the cursor is in back into plain text. */
export function toggleLink(view: EditorView) {
  const { linkOpen, linkClose } = view.state.facet(markupFacet)
  const link = linkAt(view.state)
  if (link) {
    view.dispatch({ changes: [{ from: link.from, to: link.from + linkOpen.length }, { from: link.to - linkClose.length, to: link.to }] })
    view.focus()
    return true
  }
  const shift = linkOpen.length
  view.dispatch(view.state.changeByRange((r) => ({
    changes: [{ from: r.from, insert: linkOpen }, { from: r.to, insert: linkClose }],
    range: r.empty ? EditorSelection.cursor(r.from + shift) : EditorSelection.range(r.from + shift, r.to + shift),
  })))
  view.focus()
  if (view.state.selection.main.empty) startCompletion(view)
  return true
}

/** Pressing Enter in a lecture title goes below it instead of splitting off the date. */
export function leaveHeading(view: EditorView) {
  const { main } = view.state.selection
  const line = view.state.doc.lineAt(main.head)
  const date = /^# .*?(\s*\(\d{4}-\d{2}-\d{2}\)\s*)$/.exec(line.text)
  if (!date || main.head === line.from || main.head === line.to) return false
  view.dispatch({ changes: { from: line.to, insert: '\n' }, selection: { anchor: line.to + 1 }, scrollIntoView: true })
  return true
}

export function appendLecture(view: EditorView, heading: string) {
  const { doc } = view.state
  const end = /\s*$/.exec(doc.toString())!.index
  const gap = end ? '\n\n' : ''
  const title = end + gap.length + heading.indexOf('Untitled')
  view.dispatch({
    changes: { from: end, to: doc.length, insert: `${gap}${heading}\n` },
    selection: { anchor: title, head: title + 'Untitled'.length },
    effects: EditorView.scrollIntoView(title, { y: 'start', yMargin: 40 }),
  })
  view.focus()
}

/** Puts text on lines of its own below the cursor, and selects the part to type over. */
export function insertBlock(view: EditorView, text: string, select: string) {
  const { doc, selection } = view.state
  const line = doc.lineAt(selection.main.head)
  const empty = !line.text.trim()
  const above = empty ? (line.number > 1 && doc.line(line.number - 1).text.trim() ? '\n' : '') : '\n\n'
  const from = empty ? line.from : line.to
  const at = from + above.length + text.indexOf(select)
  view.dispatch({
    changes: { from, to: line.to, insert: `${above}${text}\n` },
    selection: { anchor: at, head: at + select.length },
    scrollIntoView: true,
  })
  view.focus()
}
