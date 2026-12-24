import { isolateHistory } from '@codemirror/commands'
import { Annotation, Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

export const fromElsewhere = Annotation.define<boolean>()

/** Brings in text from disk or another device, changing only what differs so the cursor stays put. */
export function replaceText(view: EditorView, text: string) {
  // Undo is for your own changes, so it skips these.
  changeTo(view, text, [fromElsewhere.of(true), Transaction.addToHistory.of(false)])
}

/** Rearranged notes: one step to undo, however much moved. */
export function rearrange(view: EditorView, text: string) {
  changeTo(view, text, [isolateHistory.of('full')])
}

function changeTo(view: EditorView, text: string, annotations: Annotation<unknown>[]) {
  const old = view.state.doc.toString()
  if (old === text) return
  let start = 0
  while (start < old.length && start < text.length && old[start] === text[start]) start++
  let end = 0
  while (end < old.length - start && end < text.length - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++
  view.dispatch({
    changes: { from: start, to: old.length - end, insert: text.slice(start, text.length - end) },
    annotations,
  })
}
