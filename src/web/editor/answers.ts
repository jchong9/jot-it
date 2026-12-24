import { EditorView } from '@codemirror/view'
import { answerStart } from '../../core/edit/edits.ts'
import { splitQuestion } from '../../core/parse/markup.ts'
import { analysis, markupFacet } from './analysis.ts'

export const isEmptyAnswer = (line: string, question: string) => line.trimEnd() === answerStart(question).trimEnd()

/** Starts a bullet for the answer, right below the question. */
export function startAnswer(view: EditorView, number: number) {
  const { doc } = view.state
  const line = doc.line(number)
  const start = answerStart(line.text)
  const next = number < doc.lines ? doc.line(number + 1) : null
  if (next && isEmptyAnswer(next.text, line.text)) view.dispatch({ selection: { anchor: next.to }, scrollIntoView: true })
  else {
    view.dispatch({
      changes: { from: line.to, insert: `\n${start}` }, selection: { anchor: line.to + 1 + start.length }, scrollIntoView: true, userEvent: 'input',
    })
  }
  view.focus()
}

/** Enter at the end of a question goes on to its answer. Enter again leaves it open. */
export function answerNext(view: EditorView) {
  const { main } = view.state.selection
  const line = view.state.doc.lineAt(main.head)
  if (!main.empty || main.head !== line.to || view.state.field(analysis).fenced.has(line.number)) return false
  const above = line.number > 1 ? view.state.doc.line(line.number - 1) : null
  if (above && view.state.field(analysis).open.has(above.number) && isEmptyAnswer(line.text, above.text)) {
    view.dispatch({ changes: { from: line.from, to: line.to }, userEvent: 'delete' }) // left open
    return true
  }
  const asked = splitQuestion(line.text, view.state.facet(markupFacet))
  if (!asked?.question || asked.answer !== null) return false
  startAnswer(view, line.number)
  return true
}
