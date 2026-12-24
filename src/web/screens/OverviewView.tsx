import { useState } from 'react'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import { lectureName } from '../../core/parse/lectures.ts'
import type { Markup } from '../../core/parse/markup.ts'
import type { Place } from '../../core/parse/text.ts'
import type { Gap } from '../../core/study/gaps.ts'
import type { Overview, Point, PointKind } from '../../core/study/overview.ts'
import { remembered } from '../data/remembered.ts'
import ReadView from '../reading/ReadView.tsx'

type Shown = PointKind | 'definition'
const CHOICES: [Shown, string][] = [
  ['key', 'Key points'], ['question', 'Questions'], ['definition', 'Definitions'], ['material', 'Tables, code and images'], ['other', 'Other notes'],
]
const lastShown = remembered<Shown[]>('overview', (saved) =>
  (Array.isArray(saved) ? CHOICES.map(([k]) => k).filter((k) => saved.includes(k)) : ['key', 'question', 'definition']))

interface Props {
  course: string
  overview: Overview
  gaps: Gap[]
  markup: Markup
  concepts: Map<string, PlacedConcept>
  onVisit: (concept: PlacedConcept) => void
  loadImage: (name: string) => Promise<Blob>
  onOpen: (place: Place) => void
  onKey: (point: Point) => void
  onGaps: () => void
}

export default function OverviewView({ course, overview, gaps, markup, concepts, onVisit, loadImage, onOpen, onKey, onGaps }: Props) {
  const { lectures, glossary } = overview
  const [shown, setShown] = useState(() => new Set(lastShown.get()))
  /** Lectures showing everything, whatever is chosen above. */
  const [full, setFull] = useState<Set<string>>(new Set())
  const points = lectures.flatMap((l) => l.sections.flatMap((s) => s.points))
  const count = (kind: Shown) => (kind === 'definition' ? glossary.length : points.filter((p) => p.kind === kind).length)
  const toggle = (kind: Shown) => {
    const next = new Set(shown)
    if (!next.delete(kind)) next.add(kind)
    setShown(next)
    lastShown.set([...next])
  }

  const snippet = (text: string) => <ReadView snippet text={text} markup={markup} concepts={concepts} onVisit={onVisit} loadImage={loadImage} />
  const source = (place: Place) => <button className="source" onClick={() => onOpen(place)}>In notes</button>
  // An open question is already shown as one.
  const left = shown.has('question') ? gaps.filter((g) => g.rule !== 'question') : gaps

  return (
    <article className="page reading overview">
      <div className="overview-top">
        <h1>{course}</h1>
        <button className="print" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <div className="choices" role="group" aria-label="Show in overview">
        {CHOICES.map(([kind, label]) => (
          <button key={kind} aria-pressed={shown.has(kind)} onClick={() => toggle(kind)}>{label} <span className="number">{count(kind)}</span></button>
        ))}
      </div>
      {!points.length && !glossary.length && <p className="hint">Nothing here yet. What you write in this course is gathered on this page.</p>}
      {lectures.map((lecture) => {
        const id = `${lecture.note} ${lecture.line}`
        const all = lecture.sections.flatMap((s) => s.points)
        const visible = (p: Point) => full.has(id) || shown.has(p.kind)
        const sections = lecture.sections.map((s) => ({ ...s, points: s.points.filter(visible) })).filter((s) => s.points.length)
        const mixed = sections.some((s) => s.points.some((p) => p.kind === 'other'))
        const hidden = all.filter((p) => !visible(p)).length
        return (
          <section key={id} className={`${sections.length ? '' : 'bare-lecture'}${mixed ? ' mixed' : ''}`}>
            <h2>
              <button onClick={() => onOpen(lecture)}>
                {lectureName(lecture)}
              </button>
            </h2>
            {!sections.length && (
              <p className="hint">
                {hidden ? 'Nothing here matches what you’re showing.'
                  : lecture.definitions ? `Only definitions here${shown.has('definition') ? '. They’re in the glossary below.' : ', which you’re not showing.'}`
                    : 'No notes in this lecture yet.'}
                {hidden > 0 && <button className="show-rest" onClick={() => setFull(new Set([...full, id]))}>Show its other {hidden === 1 ? 'note' : `${hidden} notes`}</button>}
              </p>
            )}
            {sections.map((section) => (
              <div key={section.line}>
                {section.heading && <h3>{section.heading}</h3>}
                <ul className="points">
                  {section.points.map((p) => (
                    <li key={p.line} className={`is-${p.kind}`}>
                      <div>
                        {p.kind === 'question' ? <div className="asked">{snippet(p.text)}</div> : snippet(p.text)}
                        {p.kind === 'question' && (p.answer === null ? <p className="hint">No answer yet</p> : snippet(p.answer))}
                      </div>
                      <span className="actions">
                        {p.kind === 'other' && <button className="source" onClick={() => onKey(p)}>Make key point</button>}
                        {source(p)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {full.has(id) && (
              <button className="show-rest" onClick={() => { const next = new Set(full); next.delete(id); setFull(next) }}>Show less</button>
            )}
          </section>
        )
      })}
      {shown.has('definition') && glossary.length > 0 && (
        <section>
          <h2>Glossary</h2>
          <dl>
            {glossary.map((entry) => (
              <div key={entry.name}>
                <dt>{entry.name}</dt>
                {entry.meanings.map((m) => (
                  <dd key={`${m.note} ${m.line}`}>
                    <div>
                      {entry.meanings.length > 1 && <p className="hint">In {m.lecture}</p>}
                      {snippet(m.text)}
                    </div>
                    <span className="actions">{source(m)}</span>
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </section>
      )}
      {left.length > 0 && (
        <section>
          <h2>Still unfinished</h2>
          <ul className="left-over">{left.map((g) => <li key={`${g.id} ${g.note} ${g.line}`}>{g.text}</li>)}</ul>
        </section>
      )}
      {gaps.length > 0 && <button className="see-gaps" onClick={onGaps}>Work through gaps</button>}
    </article>
  )
}
