import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import type { PlacedConcept } from '../../../core/parse/concepts.ts'
import type { Place } from '../../../core/parse/text.ts'
import type { Connection, MapConcept, Mention } from '../../../core/study/map.ts'
import type { Progress } from '../../../core/study/practice.ts'
import { ConceptName, type StandingOf } from './ConceptName.tsx'
import { Evidence } from './Evidence.tsx'

function wentText({ got, missed, total, at }: Progress) {
  const cards = `${total} practice ${total === 1 ? 'card' : 'cards'}`
  if (!at) return `${cards}, not practiced yet`
  const left = total - got - missed
  const parts = [missed && `${missed} missed`, got && `${got} got`, left && `${left} new`].filter(Boolean)
  return `${cards}: ${parts.join(', ')}. Last practiced ${new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`
}

/** Everything about one concept: what it means, how practice went, and where it comes up. */
export function ConceptDetails({ concept, progress, standing, connections, byKey, snippet, long, onShortName, onOtherName, onPractice, onRelate, onChoose, onOpen, onDefine }: {
  /** What this may be short for. */
  long?: PlacedConcept; onShortName: (long: PlacedConcept) => Promise<void>; onOtherName?: () => void; onPractice?: () => void; onRelate?: () => void
  progress?: Progress; standing: StandingOf
  concept: MapConcept; connections: Connection[]; byKey: Map<string, MapConcept>; snippet: (text: string) => ReactNode
  onChoose: (key: string | null) => void; onOpen: (place: Place) => void; onDefine: (concept: MapConcept, meaning: string) => Promise<void>
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && !value.trim()) onChoose(null) }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  })
  const save = (e: FormEvent) => {
    e.preventDefault()
    onDefine(concept, value).then(() => setValue(''), (problem: Error) => setError(problem.message))
  }
  const place = (m: Mention) => <Evidence key={`${m.note} ${m.line}`} mention={m} fallback={concept.name} onOpen={onOpen} />
  // Lines already shown under a connection aren't repeated.
  const shown = new Set(connections.flatMap((c) => c.why.slice(0, 2)).map((m) => `${m.note} ${m.line}`))
  const elsewhere = concept.mentions.filter((m) => !shown.has(`${m.note} ${m.line}`))
  return (
    <aside className="details" aria-label={concept.name}>
      <header>
        <h2 className={concept.meanings.length ? 'hl-definition' : ''}>{concept.name}</h2>
        <button className="close" onClick={() => onChoose(null)}>Close</button>
      </header>
      {concept.also.length > 0 && <p className="hint">Also called {concept.also.join(', ')}</p>}
      {concept.meanings.map((m) => (
        <div key={`${m.note} ${m.line}`} className="meaning">
          {m.text ? snippet(m.text) : <p className="hint">No definition written yet</p>}
          <button className="source" onClick={() => onOpen(m)}>{m.lecture}</button>
        </div>
      ))}
      {!concept.meanings.length && (
        <form onSubmit={save}>
          <label>
            What does “{concept.name}” mean?
            <textarea rows={2} value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <button className="primary">Save definition</button>
        </form>
      )}
      {progress && <p className="hint">{wentText(progress)}</p>}
      {long && <button className="same" onClick={() => void onShortName(long).catch((problem: Error) => setError(problem.message))}>It’s short for {long.name}</button>}
      {onRelate && <button className="same" onClick={onRelate}>How is this related to…</button>}
      {onPractice && <button className="same" onClick={onPractice}>Practice this and its connections</button>}
      {onOtherName && <button className="same" onClick={onOtherName}>{concept.meanings.length ? 'Add another name' : 'It’s another name for…'}</button>}
      {error && <p className="problem" role="alert">{error}</p>}
      <h3>Connected to</h3>
      {!connections.length && <p className="hint">Nothing yet. Link to it from a note about something related.</p>}
      <ul>
        {connections.map((c) => {
          const other = byKey.get(c.a === concept.key ? c.b : c.a)!
          return <li key={other.key}><ConceptName concept={other} standing={standing(other)} onChoose={onChoose} />{c.why.slice(0, 2).map(place)}</li>
        })}
      </ul>
      {elsewhere.length > 0 && (
        <>
          <h3>{connections.length ? 'Also in' : 'Found in'}</h3>
          {(all ? elsewhere : elsewhere.slice(0, 5)).map(place)}
          {elsewhere.length > 5 && !all && <button className="show-rest" onClick={() => setAll(true)}>Show {elsewhere.length - 5} more</button>}
        </>
      )}
    </aside>
  )
}
