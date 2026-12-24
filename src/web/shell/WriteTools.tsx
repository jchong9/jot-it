import { indentLess, indentMore } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { newLectureHeading } from '../../core/parse/lectures.ts'
import { appendLecture, insertDefinition, insertLink, markLines, markUnfinished, toggleHeading } from '../editor/commands.ts'
import type { Notebook } from '../state/useNotebook.ts'
import { ToolRow } from './ToolRow.tsx'

function today() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

interface Props { notebook: Notebook; onInsert: () => void; onArrange: () => void }

/** The buttons for marking up a note. */
export function WriteTools({ notebook: { view, courses, open, lectures, markup }, onInsert, onArrange }: Props) {
  const withView = (action: (v: EditorView) => void) => () => { if (view.current) action(view.current) }

  function newLecture() {
    if (!view.current || !open) return
    const elsewhere = courses?.find((c) => c.name === open.course)?.notes.filter((n) => n.name !== open.note) ?? []
    const numbers = [...lectures, ...elsewhere.flatMap((n) => n.lectures)].map((l) => l.number)
    appendLecture(view.current, newLectureHeading(numbers, today()))
  }

  return (
    // Pressing these leaves the cursor and a phone's keyboard where they are.
    <div className="tools-place" onMouseDown={(e) => e.preventDefault()}>
      <ToolRow className="tools" role="toolbar" aria-label="Mark up your notes">
        <button className={`primary${lectures.length ? ' later' : ''}`} onClick={newLecture}>New lecture</button>
        <button onClick={withView(toggleHeading)}><strong>Heading</strong></button>
        <button title="Define a concept, so you can link to it. It can have other names: Binary search tree (BST), Hash table (aka hash map)" onClick={withView(insertDefinition)}><span className="hl-definition">Definition</span></button>
        <button title="Mark this line as important" onClick={withView((v) => markLines(v, 'key'))}><span className="hl-key">Key point</span></button>
        <button title="Mark this line as a question" onClick={withView((v) => markLines(v, 'question'))}><span className="hl-question">Question</span></button>
        {markup.unfinished.length > 0 && <button title="Mark this line as needing more work" onClick={withView(markUnfinished)}><span className="hl-gap">Unfinished</span></button>}
        <button title="Link to a concept you’ve defined" onClick={withView(insertLink)}><span className="hl-link">Link concept</span></button>
        <button onClick={onInsert}>Insert</button>
        <button className="touch-only" onClick={withView((v) => { indentMore(v); v.focus() })}>Indent</button>
        <button className="touch-only" onClick={withView((v) => { indentLess(v); v.focus() })}>Outdent</button>
        <button onClick={onArrange}>Arrange</button>
      </ToolRow>
    </div>
  )
}
