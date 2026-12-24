import { type FormEvent, type ReactNode, useState } from 'react'
import { DEFAULT_MARKUP, markLine, type Markup, type MarkupField, markupProblems, tidyMarkup } from '../../core/parse/markup.ts'
import { useModal } from './useModal.ts'

interface Props {
  markup: Markup
  onSave: (markup: Markup) => Promise<void>
  onClose: () => void
}

/** The list is edited as text, so commas can be typed freely. */
const toDraft = (m: Markup) => ({ ...m, unfinished: m.unfinished.join(', ') })
type Draft = ReturnType<typeof toDraft>
const fromDraft = (d: Draft): Markup => tidyMarkup({ ...d, unfinished: d.unfinished.split(',') })

/** A marker nobody can type, so that each example shows only its own kind of note. */
const NONE = '\0'
const ONLY: Markup = { definition: NONE, key: NONE, question: NONE, linkOpen: NONE, linkClose: NONE, unfinished: [], ignoreCase: false }

export function MarkupDialog({ markup, onSave, onClose }: Props) {
  const ref = useModal()
  const [draft, setDraft] = useState(() => toDraft(markup))
  const [error, setError] = useState('')

  const next = fromDraft(draft)
  const problems = markupProblems(next)

  // The page can't take focus until the dialog is closed, so close it before saying so.
  function finish() {
    ref.current?.close()
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (Object.keys(problems).length) {
      ref.current!.querySelector<HTMLElement>('[aria-invalid="true"]')!.focus()
      return
    }
    try {
      await onSave(next)
      finish()
    } catch (problem) {
      setError((problem as Error).message)
    }
  }

  const input = (key: MarkupField, label: string) => (
    <input
      aria-label={label} value={draft[key]} spellCheck={false} autoCapitalize="off"
      aria-invalid={!!problems[key]} aria-describedby={problems[key] && `${key}-problem`}
      onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); setError('') }}
    />
  )

  const row = (name: string, keys: MarkupField[], field: ReactNode, example: string) => {
    const shown = keys.every((k) => [next[k]].flat().some(Boolean))
    const only = { ...ONLY, ignoreCase: next.ignoreCase, ...Object.fromEntries(keys.map((k) => [k, next[k]])) }
    return (
      <div className="row">
        <span>{name}</span>
        {field}
        <div className="result-of">
          {shown && <p className="example"><Example line={example} markup={only} /></p>}
          <div aria-live="polite">
            {keys.map((k) => problems[k] && <p key={k} id={`${k}-problem`} className="problem">{problems[k]}</p>)}
          </div>
        </div>
      </div>
    )
  }

  return (
    <dialog ref={ref} className="markup" onClose={onClose} aria-labelledby="markup-title">
      <form onSubmit={submit}>
        <h2 id="markup-title">Customize markup</h2>
        <fieldset>
          {row('Definition', ['definition'], input('definition', 'Definition marker'), `Enzyme ${next.definition} speeds up reactions`)}
          {row('Key point', ['key'], input('key', 'Key point marker'), `${next.key} Enzymes are reusable`)}
          {row('Question', ['question'], input('question', 'Question marker'), `${next.question} Why does heat matter`)}
          {row('Linked concept', ['linkOpen', 'linkClose'], (
            <span className="pair">{input('linkOpen', 'Link start')}{input('linkClose', 'Link end')}</span>
          ), `Binds the ${next.linkOpen}active site${next.linkClose}`)}
          {row('Unfinished', ['unfinished'], input('unfinished', 'Unfinished markers'), `Inhibitors: ${next.unfinished[0]} check slides`)}
        </fieldset>
        <p className="hint">A definition can have other names in brackets, such as Binary search tree (BST) or Hash table (aka hash map).</p>
        <p className="hint">Separate unfinished markers with commas. Each one highlights the rest of its line.</p>
        <label className="check">
          <input type="checkbox" checked={draft.ignoreCase} onChange={(e) => setDraft({ ...draft, ignoreCase: e.target.checked })} />
          Ignore capitals, so “todo” works like “TODO”
        </label>
        <p className="hint">This applies to every course. Text you’ve already written isn’t changed, so lines using an old marker lose their highlight.</p>
        {error && <p className="problem" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="reset" onClick={() => { setDraft(toDraft(DEFAULT_MARKUP)); setError('') }}>Use standard markup</button>
          <button type="button" onClick={finish}>Cancel</button>
          <button className="primary">Save markup</button>
        </div>
      </form>
    </dialog>
  )
}

function Example({ line, markup }: { line: string; markup: Markup }) {
  const parts: ReactNode[] = []
  let at = 0
  for (const m of markLine(line, markup)) {
    if (m.from < at) continue // examples show only the outer highlight
    parts.push(line.slice(at, m.from), <span key={m.from} className={`hl-${m.type}`}>{line.slice(m.from, m.to)}</span>)
    at = m.to
  }
  return <>{parts}{line.slice(at)}</>
}
