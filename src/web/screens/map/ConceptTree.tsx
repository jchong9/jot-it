import { useEffect, useRef, useState } from 'react'
import type { Markup } from '../../../core/parse/markup.ts'
import { saying } from '../../../core/parse/text.ts'
import type { CourseMap } from '../../../core/study/map.ts'
import { ConceptName, type StandingOf, STANDINGS } from './ConceptName.tsx'

/** The same concepts as a list, under the lecture each belongs to. */
export function ConceptTree({ standing, map, markup, lecture, found, marked, onChoose }: {
  standing: StandingOf; map: CourseMap; markup: Markup; lecture: string; found: Set<string> | null; marked: string[]; onChoose: (key: string | null) => void
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const page = useRef<HTMLDivElement>(null)
  // The details open over the lower half of a phone's screen.
  useEffect(() => {
    if (marked.length) page.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [marked.join('\n')])
  const count = (key: string) => map.connections.filter((c) => c.a === key || c.b === key).length
  return (
    <div className="page tree" ref={page}>
      <ul>
        {map.lectures.filter((l) => !lecture || l.id === lecture).map((l) => {
          const own = map.concepts.filter((c) => c.home === l.id && (!found || found.has(c.key)))
          if (found && !own.length) return null
          const open = !!found || !closed.has(l.id)
          return (
            <li key={l.id}>
              {own.length ? (
                <button
                  className="branch" aria-expanded={open}
                  onClick={() => { const next = new Set(closed); if (!next.delete(l.id)) next.add(l.id); setClosed(next) }}
                >
                  {l.name} <span className="number">{own.length}</span>
                </button>
              ) : <p className="branch hint">{l.name}: no concepts</p>}
              {open && own.length > 0 && (
                <ul>
                  {own.map((c) => (
                    <li key={c.key}>
                      <ConceptName concept={c} standing={standing(c)} chosen={marked.includes(c.key)} onChoose={onChoose} />
                      <span className="brief">{saying(c.meanings[0]?.text.split('\n')[0] ?? '', markup) || (c.meanings.length ? '' : 'Not defined yet')}</span>
                      {['missed', 'some', 'got'].includes(standing(c)!) && <span className="hint went">{STANDINGS.find(([k]) => k === standing(c))![1]}</span>}
                      {count(c.key) > 0 && <span className="hint">{count(c.key)} {count(c.key) === 1 ? 'connection' : 'connections'}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
