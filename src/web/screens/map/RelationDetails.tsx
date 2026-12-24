import { useEffect, useRef } from 'react'
import type { Place } from '../../../core/parse/text.ts'
import type { Step } from '../../../core/study/chain.ts'
import type { MapConcept } from '../../../core/study/map.ts'
import { ConceptName, type StandingOf } from './ConceptName.tsx'
import { Evidence } from './Evidence.tsx'

/** Two concepts to compare. Either may still be missing. */
export interface Relation { from: string | null; to: string | null }

interface Props {
  relation: Relation
  onRelation: (relation: Relation) => void
  /** From one to the other; null when nothing joins them, or until both are chosen. */
  chain: Step[] | null
  /** Shows connections that are hidden, when only those would join them. */
  onShowMentions?: () => void
  byKey: Map<string, MapConcept>
  standing: StandingOf
  onChoose: (key: string) => void
  onOpen: (place: Place) => void
  onClose: () => void
}

/** How two concepts are related: each step between them, with the lines in your notes that say so. */
export function RelationDetails({ relation, onRelation, chain, onShowMentions, byKey, standing, onChoose, onOpen, onClose }: Props) {
  const panel = useRef<HTMLElement>(null)
  const { from, to } = relation
  const names = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
  const both = from !== null && to !== null
  useEffect(() => {
    if (!both) [...panel.current!.querySelectorAll('select')].find((s) => !s.value)?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  })
  const pick = (label: string, end: 'from' | 'to', other: string | null) => (
    <select aria-label={label} value={relation[end] ?? ''} onChange={(e) => onRelation({ ...relation, [end]: e.target.value || null })}>
      <option value="">Choose a concept</option>
      {names.filter((c) => c.key !== other).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
    </select>
  )
  const name = (key: string) => <ConceptName concept={byKey.get(key)!} standing={standing(byKey.get(key)!)} onChoose={onChoose} />
  return (
    <aside className="details relation" aria-label="How are these related?" ref={panel}>
      <header>
        <h2>How are these related?</h2>
        <button className="close" onClick={onClose}>Close</button>
      </header>
      <div className="ends">
        {pick('First concept', 'from', to)}
        {pick('Second concept', 'to', from)}
      </div>
      <p className="hint" role="status">
        {!both ? 'Choose two concepts, here or on the map.'
          : chain ? (chain.length === 1 ? 'Directly connected' : `Connected in ${chain.length} steps`)
          : onShowMentions ? 'Only concepts named together join these, and those are hidden.'
          : 'Nothing in your notes joins these yet. To connect them, link one from a note about the other, or link both to something they share.'}
      </p>
      {both && !chain && onShowMentions && <button className="same" onClick={onShowMentions}>Show concepts named together</button>}
      {chain && (
        <ol className="chain">
          {chain.map(({ from: key, connection }) => (
            <li key={key}>
              {name(key)}
              <div className={`step ${connection.kind}`}>
                {connection.why.slice(0, 2).map((m) => <Evidence key={`${m.note} ${m.line}`} mention={m} onOpen={onOpen} />)}
              </div>
            </li>
          ))}
          <li>{name(to!)}</li>
        </ol>
      )}
    </aside>
  )
}
