import { EditorView } from '@codemirror/view'
import { showCard } from './links.ts'

/** Without a mouse, focusing brings up the keyboard, so only do that when asked to write. */
const canFocusFreely = () => matchMedia('(hover: hover)').matches

/** Moves the cursor to a line, or with `look` only scrolls there. */
export function goToLine(view: EditorView, number: number, { write = false, center = false, look = false } = {}) {
  const line = view.state.doc.line(Math.min(number, view.state.doc.lines))
  view.dispatch({
    selection: look ? undefined : { anchor: line.to },
    effects: [showCard.of(null), EditorView.scrollIntoView(line.from, center ? { y: 'center' } : { y: 'start', yMargin: 24 })],
  })
  if (write || canFocusFreely()) view.focus()
}

/** Back to where you were writing. */
export function goToCursor(view: EditorView) {
  view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }) })
  if (canFocusFreely()) view.focus()
}

/** The first line on screen. */
export const topLine = (view: EditorView) =>
  view.state.doc.lineAt(view.lineBlockAtHeight(Math.max(0, view.scrollDOM.scrollTop)).from).number

/** Whether the cursor can be seen. */
export function cursorShown(view: EditorView) {
  const at = view.coordsAtPos(view.state.selection.main.head)
  const page = view.scrollDOM.getBoundingClientRect()
  return !!at && at.bottom > page.top && at.top < page.bottom
}
