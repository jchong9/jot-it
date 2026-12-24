import { useMemo, useRef, useState } from 'react'
import { longFor, type PlacedConcept } from '../../../core/parse/concepts.ts'
import type { Markup } from '../../../core/parse/markup.ts'
import { fold } from '../../../core/parse/text.ts'
import { findChain } from '../../../core/study/chain.ts'
import type { CourseMap, MapConcept } from '../../../core/study/map.ts'
import type { Progress, Standing } from '../../../core/study/practice.ts'
import { remembered, rememberedSwitch } from '../../data/remembered.ts'
import ReadView from '../../reading/ReadView.tsx'
import { ConceptDetails } from './ConceptDetails.tsx'
import { STANDINGS } from './ConceptName.tsx'
import { ConceptTree } from './ConceptTree.tsx'
import { ConceptWeb } from './ConceptWeb.tsx'
import { type Relation, RelationDetails } from './RelationDetails.tsx'

/** What is chosen on the map, kept while you visit a note. */
export interface MapState { course: string; chosen: string | null; lecture: string; /** Set while two concepts are being related */ relation: Relation | null }

interface Props {
  map: CourseMap
  /** How practice has gone, by concept. */
  progress: Map<string, Progress>
  markup: Markup
  state: MapState
  onState: (state: MapState) => void
  concepts: Map<string, PlacedConcept>
  loadImage: (name: string) => Promise<Blob>
  onOpen: (place: { note: string; line: number }) => void
  onDefine: (concept: MapConcept, meaning: string) => Promise<void>
  onShortName: (concept: PlacedConcept, short: string) => Promise<void>
  /** Asks for another name for a defined concept, or which one an undefined name belongs to. */
  onOtherName: (concept: MapConcept) => void
  onPractice: (key: string) => void
  onWrite: () => void
}

type Layout = 'web' | 'tree'
const lastLayout = remembered<Layout>('map', (saved) => (saved === 'tree' ? 'tree' : 'web'))
const mentionsShown = rememberedSwitch('map-mentions', true)

export default function MapView({ map, progress, markup, state, onState, concepts, loadImage, onOpen, onDefine, onShortName, onOtherName, onPractice, onWrite }: Props) {
  const [layout, setLayout] = useState(lastLayout.get)
  const [mentions, setMentions] = useState(mentionsShown.get)
  const relateButton = useRef<HTMLButtonElement>(null)
  const showMentions = (on: boolean) => { setMentions(on); mentionsShown.set(on) }
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Standing | null>(null)
  const byKey = useMemo(() => new Map(map.concepts.map((c) => [c.key, c])), [map])
  const known = (key: string | null | undefined) => (key != null && byKey.has(key) ? key : null)
  /** Without concepts that have since left the notes. */
  const relation = state.relation && { from: known(state.relation.from), to: known(state.relation.to) }
  const ends = relation ? [relation.from, relation.to].filter((k) => k !== null) : []
  // What joins two concepts may be anywhere in the course.
  const lecture = !relation && map.lectures.some((l) => l.id === state.lecture) ? state.lecture : ''
  const chosen = relation || state.chosen === null ? undefined : byKey.get(state.chosen)
  /** Fills in the relation while it needs a concept; otherwise shows this one. */
  const choose = (key: string | null) => {
    if (!relation || ends.length === 2) return onState({ ...state, chosen: key ?? (relation ? state.chosen : null), relation: null })
    if (key === null || ends.includes(key)) return
    relate(relation.from === null ? { ...relation, from: key } : { ...relation, to: key })
  }
  const relate = (next: Relation | null) => { setQuery(''); setPicked(null); onState({ ...state, relation: next }) }

  const connections = useMemo(() => map.connections.filter((c) => mentions || c.kind === 'linked'), [map, mentions])
  const chain = useMemo(() => (ends.length === 2 ? findChain(connections, ends[0]!, ends[1]!) : null), [connections, ends.join('\n')])
  const chainKeys = useMemo(() => chain && ends.length === 2 ? [ends[0]!, ...chain.map((s) => s.to)] : null, [chain])
  /** One lecture's concepts, with what they connect to in others. */
  const [near, lines] = useMemo(() => {
    const own = (key: string) => !lecture || byKey.get(key)!.home === lecture
    const lines = connections.filter((c) => own(c.a) || own(c.b))
    const keys = new Set([...map.concepts.filter((c) => own(c.key)).map((c) => c.key), ...lines.flatMap((c) => [c.a, c.b])])
    return [map.concepts.filter((c) => keys.has(c.key)), lines]
  }, [map, byKey, connections, lecture])
  const standing = (c: MapConcept): Standing | null => (c.meanings.length ? progress.get(c.key)?.standing ?? 'new' : null)
  const practiced = [...progress.values()].some((p) => p.standing !== 'new')
  /** The concepts with each standing, among those shown. */
  const standings = useMemo(() => {
    const here = layout === 'tree' && lecture ? near.filter((c) => c.home === lecture) : near
    return new Map(STANDINGS.map(([k]) => [k, here.filter((c) => standing(c) === k)]))
  }, [near, layout, lecture, progress])
  const only = practiced && picked !== null && standings.get(picked)!.length ? picked : null
  const found = useMemo(() => {
    const wanted = fold(query.trim())
    if (!wanted && only === null) return null
    return new Set((only === null ? near : standings.get(only)!).filter((c) => [c.name, ...c.also].some((n) => fold(n).includes(wanted))).map((c) => c.key))
  }, [near, query, only, standings])

  if (!map.concepts.length) {
    return (
      <div className="empty">
        <p>The map shows the concepts in this course and how they connect. There are none yet.</p>
        <p>To add one, define a term in your notes: <span className="hl-definition">Hash table</span> {markup.definition} stores items by key</p>
        <button className="primary" onClick={onWrite}>Go to your notes</button>
      </div>
    )
  }
  const bothKinds = new Set(map.connections.map((c) => c.kind)).size > 1
  return (
    <div className={`map${relation ? ' relating' : ''}`}>
      <form
        className="map-tools"
        onSubmit={(e) => {
          e.preventDefault()
          const first = near.find((c) => found?.has(c.key))
          if (!first) return
          choose(first.key)
          setQuery('')
          setPicked(null)
          // A phone's keyboard would cover the details.
          if (!matchMedia('(hover: hover)').matches) (document.activeElement as HTMLElement).blur()
        }}
      >
        <div className="modes" role="group" aria-label="Map layout">
          {([['web', 'Connections'], ['tree', 'By lecture']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={layout === k} onClick={() => { setLayout(k); lastLayout.set(k) }}>{label}</button>
          ))}
        </div>
        <input type="search" aria-label="Find a concept" placeholder="Find a concept" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        {map.lectures.length > 1 && (
          <select aria-label="Lecture" value={lecture} onChange={(e) => onState({ ...state, lecture: e.target.value, relation: null })}>
            <option value="">All lectures</option>
            {map.lectures.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
        {map.concepts.length > 1 && (
          <button type="button" className="relate" ref={relateButton} aria-label="Relate two concepts" aria-expanded={!!relation} onClick={() => relate(relation ? null : { from: chosen?.key ?? null, to: null })}>Relate<span> two concepts</span></button>
        )}
      </form>
      {practiced ? (
        <div className="standings" role="group" aria-label="Show by how practice went">
          {STANDINGS.filter(([k]) => standings.get(k)!.length).map(([k, label]) => (
            <button key={k} aria-pressed={only === k} onClick={() => { setPicked(only === k ? null : k); if (layout === 'web' && !relation) choose(null) }}>
              <span className={`swatch ${k}`} aria-hidden="true" />{label} <span className="number">{standings.get(k)!.length}</span>
            </button>
          ))}
        </div>
      ) : progress.size > 0 && <p className="hint standings">Concepts change color here as you practice them.</p>}
      {found?.size === 0 && <p className="hint none-found" role="status">No concept here matches “{query.trim()}”.</p>}
      <div className={`map-body${chosen || relation ? ' with-details' : ''}`}>
        {layout === 'web'
          ? <ConceptWeb standing={standing} concepts={near} connections={lines} chosen={chosen?.key ?? null} ends={ends} chain={chainKeys} found={found} markup={markup} onChoose={(key) => { if (key !== null) { setQuery(''); setPicked(null) } choose(key) }}
              legend={bothKinds && (
                <div className="legend">
                  <p><span className="line" aria-hidden="true" />Linked by you</p>
                  <label className="check">
                    <span className="line dashed" aria-hidden="true" />Named together
                    <input type="checkbox" checked={mentions} onChange={(e) => showMentions(e.target.checked)} />
                  </label>
                </div>
              )} />
          : <ConceptTree standing={standing} markup={markup} map={map} lecture={lecture} found={found ?? (chainKeys && new Set(chainKeys))} marked={relation ? ends : chosen ? [chosen.key] : []} onChoose={choose} />}
        {relation && (
          <RelationDetails
            relation={relation} onRelation={relate} chain={chain} byKey={byKey} standing={standing}
            onShowMentions={ends.length === 2 && !chain && !mentions && findChain(map.connections, ends[0]!, ends[1]!) ? () => showMentions(true) : undefined}
            onChoose={choose} onOpen={onOpen} onClose={() => { relate(null); relateButton.current?.focus({ preventScroll: true }) }}
          />
        )}
        {chosen && (
          <ConceptDetails
            key={chosen.key} concept={chosen} progress={progress.get(chosen.key)} standing={standing} connections={map.connections.filter((c) => c.a === chosen.key || c.b === chosen.key)} byKey={byKey}
            snippet={(text) => <ReadView snippet text={text} markup={markup} concepts={concepts} loadImage={loadImage} onVisit={(c) => choose(map.keyOf(c.name))} />}
            long={longFor(chosen.name, new Set(concepts.values()))}
            onShortName={(long) => onShortName(long, chosen.name).then(() => choose(map.keyOf(long.name)))}
            onPractice={chosen.meanings.some((m) => m.text) ? () => onPractice(chosen.key) : undefined}
            onRelate={map.concepts.length > 1 ? () => relate({ from: chosen.key, to: null }) : undefined}
            onOtherName={concepts.size ? () => onOtherName(chosen) : undefined}
            onChoose={choose} onOpen={onOpen} onDefine={onDefine}
          />
        )}
      </div>
    </div>
  )
}
