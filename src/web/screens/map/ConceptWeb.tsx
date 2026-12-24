import type { Core } from 'cytoscape'
import { type ReactNode, useEffect, useRef } from 'react'
import type { Markup } from '../../../core/parse/markup.ts'
import type { Connection, MapConcept } from '../../../core/study/map.ts'
import { useDark } from '../../shell/theme.ts'
import { ConceptName, type StandingOf } from './ConceptName.tsx'
import { centerWeb, colorWeb, drawWeb, fitWeb, focusWeb, openWeb, zoomWeb } from './webGraph.ts'

/** Concepts drawn with lines between the connected ones. */
export function ConceptWeb({ standing, concepts, connections, chosen, found, markup, legend, onChoose }: {
  standing: StandingOf; legend: ReactNode
  concepts: MapConcept[]; connections: Connection[]; chosen: string | null; found: Set<string> | null; markup: Markup; onChoose: (key: string | null) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const cy = useRef<Core | null>(null)
  const latest = useRef({ chosen, onChoose })
  latest.current = { chosen, onChoose }
  const joined = new Set(connections.flatMap((c) => [c.a, c.b]))
  const alone = concepts.filter((c) => !joined.has(c.key))
  const dark = useDark()
  const standings = new Map(concepts.map((c) => [c.key, standing(c) ?? 'new']))
  const color = useRef(() => {})
  color.current = () => { if (cy.current) colorWeb(cy.current, (key) => standings.get(key) ?? 'new') }
  // Redrawn only when what it shows has changed, so it doesn't jump about.
  const shape = JSON.stringify([concepts.filter((c) => joined.has(c.key)).map((c) => [c.key, c.name, !!c.meanings.length]), connections.map((c) => [c.a, c.b, c.kind])])

  useEffect(() => {
    if (!box.current) return
    let gone = false
    let watch: ResizeObserver | undefined
    void document.fonts.load("650 16px 'Atkinson Hyperlegible Next Variable'").finally(() => {
      if (gone || !box.current) return
      const drawn = drawWeb(box.current, concepts.filter((c) => joined.has(c.key)), connections, (key) => latest.current.onChoose(key))
      cy.current = drawn
      color.current()
      const settle = () => {
        drawn.resize()
        if (latest.current.chosen !== null && drawn.getElementById(latest.current.chosen).nonempty()) centerWeb(drawn, latest.current.chosen, false)
        else openWeb(drawn)
      }
      focusWeb(drawn, latest.current.chosen, null)
      settle()
      let size = ''
      watch = new ResizeObserver(([entry]) => {
        const now = `${entry!.contentRect.width} ${entry!.contentRect.height}`
        if (size && size !== now) settle()
        size = now
      })
      watch.observe(box.current)
    })
    return () => {
      gone = true
      watch?.disconnect()
      cy.current?.destroy()
      cy.current = null
    }
  }, [shape, dark])
  useEffect(() => color.current(), [JSON.stringify([...standings])])

  useEffect(() => {
    if (!cy.current) return
    focusWeb(cy.current, found ? null : chosen, found)
    if (found?.size) fitWeb(cy.current, cy.current.nodes().filter((n) => found.has(n.id())), true, cy.current.width() < 500 ? 84 : 0)
    else if (chosen !== null) centerWeb(cy.current, chosen)
  }, [chosen, found])

  const act = (action: (c: Core) => void) => () => { if (cy.current) action(cy.current) }
  return (
    <div className="web">
      {connections.length > 0 ? (
        <div className="canvas">
          <div ref={box} role="img" aria-label={`${joined.size} connected concepts. Choose By lecture for the same concepts as a list.`} />
          {legend}
          <div className="zoom">
            <button aria-label="Zoom in" onClick={act((c) => zoomWeb(c, 1.35))}>+</button>
            <button aria-label="Zoom out" onClick={act((c) => zoomWeb(c, 1 / 1.35))}>−</button>
            <button onClick={act((c) => fitWeb(c))}>Show all</button>
          </div>
        </div>
      ) : (
        <p className="nothing">
          Nothing here is connected yet. Concepts connect when a note about one links to another, like {markup.linkOpen}{concepts[0]?.name ?? 'Hash table'}{markup.linkClose}, or names both.
        </p>
      )}
      {!connections.length && legend}
      {alone.length > 0 && (
        <div className="alone">
          <h2>Not connected to anything</h2>
          <ul>{alone.map((c) => <li key={c.key} className={found && !found.has(c.key) ? 'faded' : undefined}><ConceptName concept={c} standing={standing(c)} chosen={c.key === chosen} onChoose={onChoose} /></li>)}</ul>
        </div>
      )}
    </div>
  )
}
