import { indentLess, indentMore } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { type ReactNode, useState } from 'react'
import { insertDefinition, insertLink, markLines, markUnfinished, toggleHeading } from '../editor/commands.ts'
import type { Notebook } from '../state/useNotebook.ts'

interface Props { notebook: Notebook; onNewLecture: () => void; onInsert: () => void }

const Icon = ({ path }: { path: string }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={path} /></svg>
/** Phones only have room for the first word. */
const Name = ({ short, rest }: { short: string; rest: ReactNode }) => <>{short}<span className="rest-of-name">{rest}</span></>

/** The buttons for marking up a note. On a phone the less common ones wait behind a plus. */
export function WriteTools({ notebook: { view, lectures, markup }, onNewLecture, onInsert }: Props) {
  const [more, setMore] = useState(false)
  const run = (action: (v: EditorView) => void) => () => {
    setMore(false)
    if (view.current) action(view.current)
  }
  return (
    // Pressing these leaves the cursor and a phone's keyboard where they are.
    <div className="tools" role="toolbar" aria-label="Mark up your notes" onMouseDown={(e) => e.preventDefault()}>
      {lectures.length === 0 && <button className="primary" onClick={onNewLecture}>New lecture</button>}
      <button title="Define a concept, so you can link to it. It can have other names: Binary search tree (BST), Hash table (aka hash map)" onClick={run(insertDefinition)}><span className="hl-definition"><span className="rest-of-name">Definition</span><span className="phone-only">Define</span></span></button>
      <button title="Mark this line as important" onClick={run((v) => markLines(v, 'key'))}><span className="hl-key"><Name short="Key" rest=" point" /></span></button>
      <button title="Mark this line as a question" onClick={run((v) => markLines(v, 'question'))}><span className="hl-question">Question</span></button>
      <button title="Link to a concept you’ve defined" onClick={run(insertLink)}><span className="hl-link"><Name short="Link" rest=" concept" /></span></button>
      <button className="touch-only icon" aria-label="Outdent" onClick={run((v) => { indentLess(v); v.focus() })}><Icon path="M20 6H4M20 12h-9M20 18H4M7 9l-3 3 3 3" /></button>
      <button className="touch-only icon" aria-label="Indent" onClick={run((v) => { indentMore(v); v.focus() })}><Icon path="M4 6h16M4 12h9M4 18h16M17 9l3 3-3 3" /></button>
      <button className="phone-only icon" aria-label="More tools" aria-expanded={more} onClick={() => setMore(!more)}><Icon path={more ? 'M6 6l12 12M18 6L6 18' : 'M12 5v14M5 12h14'} /></button>
      <div className={`more-tools${more ? ' shown' : ''}`}>
        <button title="Make this line a heading. Lecture titles always are" onClick={run(toggleHeading)}><strong>Heading</strong></button>
        {markup.unfinished.length > 0 && <button title="Mark this line as needing more work" onClick={run(markUnfinished)}><span className="hl-gap">Unfinished</span></button>}
        <button onClick={() => { setMore(false); onInsert() }}>Insert</button>
      </div>
    </div>
  )
}
