import { type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { describeUnit, moveTargets } from '../../core/edit/arrange.ts'
import type { Markup } from '../../core/parse/markup.ts'
import { parseUnits, sectionEnd } from '../../core/parse/units.ts'

interface Props {
  text: string
  markup: Markup
  canUndo: boolean
  /** Moves a unit to before unit `target`, and returns where it ended up. */
  onMove: (index: number, target: number) => number
  onUndo: () => void
  onDone: () => void
}

interface Drag { index: number; pointer: number; target: number | null; line: number }

export function ArrangeView({ text, markup, canUndo, onMove, onUndo, onDone }: Props) {
  const list = useRef<HTMLOListElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [headingsOnly, setHeadingsOnly] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [news, setNews] = useState('')
  const [moved, setMoved] = useState<number | null>(null)
  const refocus = useRef<{ index: number; button: 'up' | 'down' } | null>(null)
  const pointerY = useRef(0)
  const scrolling = useRef(0)

  const units = useMemo(() => parseUnits(text).units, [text])
  const named = useMemo(() => units.map((u) => describeUnit(u, markup)), [units, markup])
  const hasHeadings = units.some((u) => u.level)
  const row = (index: number) => list.current?.querySelector<HTMLElement>(`[data-unit="${index}"]`)

  // Follow a unit that was moved with its buttons, so they can be pressed again.
  useLayoutEffect(() => {
    const next = refocus.current
    if (!next) return
    refocus.current = null
    const item = row(next.index)
    item?.scrollIntoView({ block: 'nearest' })
    const buttons = item?.querySelectorAll<HTMLButtonElement>('.steps button')
    const wanted = buttons?.[next.button === 'up' ? 0 : 1]
    ;(wanted?.disabled ? buttons?.[next.button === 'up' ? 1 : 0] : wanted)?.focus({ preventScroll: true })
  }, [text])

  function move(index: number, target: number) {
    const at = onMove(index, target)
    setMoved(at)
    const place = named[target] ? `above “${named[target].label}”` : 'to the end'
    setNews(`Moved “${named[index]!.label}” ${place}.`)
    return at
  }

  function step(index: number, button: 'up' | 'down') {
    const targets = moveTargets(units, index)
    const target = button === 'up' ? targets.findLast((t) => t < index) : targets.find((t) => t > index)
    if (target !== undefined) refocus.current = { index: move(index, target), button }
  }

  /** The nearest allowed place to the pointer, and where to draw its line. */
  function placeAt(index: number, y: number) {
    const top = list.current!.getBoundingClientRect().top
    const rows = [...list.current!.querySelectorAll<HTMLElement>('[data-unit]')]
      .map((el) => ({ unit: Number(el.dataset.unit), box: el.getBoundingClientRect() }))
    const edge = (t: number) => (rows.find((r) => r.unit >= t)?.box.top ?? rows.at(-1)!.box.bottom) - top
    // Staying put is a place too, so a drag can be called off.
    const stay = [index, sectionEnd(units, index)]
    let best = { target: null as number | null, line: edge(index), distance: Infinity }
    for (const t of [...stay, ...moveTargets(units, index)]) {
      const line = edge(t)
      const distance = Math.abs(line - (y - top))
      if (distance < best.distance) best = { target: stay.includes(t) ? null : t, line, distance }
    }
    return { target: best.target, line: best.line }
  }

  function start(e: PointerEvent, index: number) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    pointerY.current = e.clientY
    setDrag({ index, pointer: e.pointerId, ...placeAt(index, e.clientY) })
    const roll = () => {
      const box = scroller.current?.getBoundingClientRect()
      if (!box) return
      const over = pointerY.current < box.top + 60 ? pointerY.current - box.top - 60 : pointerY.current > box.bottom - 60 ? pointerY.current - box.bottom + 60 : 0
      if (over) {
        scroller.current!.scrollTop += Math.max(-14, Math.min(14, over / 4))
        setDrag((d) => d && { ...d, ...placeAt(d.index, pointerY.current) })
      }
      scrolling.current = requestAnimationFrame(roll)
    }
    scrolling.current = requestAnimationFrame(roll)
  }

  function finish(drop: boolean) {
    cancelAnimationFrame(scrolling.current)
    if (drop && drag && drag.target !== null) move(drag.index, drag.target)
    setDrag(null)
  }

  const dragEnd = drag ? sectionEnd(units, drag.index) : 0
  let depth = 0
  return (
    <section className="arrange" aria-label="Arrange notes">
      <div className="arrange-tools">
        <button className="primary" onClick={onDone}>Done</button>
        <button disabled={!canUndo} onClick={() => { onUndo(); setMoved(null); setNews('Undid the last move.') }}>Undo move</button>
        {hasHeadings && (
          <label className="check">
            <input type="checkbox" checked={headingsOnly} onChange={(e) => setHeadingsOnly(e.target.checked)} />
            Headings only
          </label>
        )}
      </div>
      <p className="visually-hidden" role="status">{news}</p>
      <div className="arrange-list" ref={scroller}>
        {!units.length && <p className="hint">Nothing to arrange yet. Write something first.</p>}
        {units.length > 0 && !hasHeadings && <p className="hint">Tip: add headings while writing, and you can move whole sections at once.</p>}
        <ol ref={list}>
          {units.map((unit, i) => {
            if (unit.level) depth = unit.level
            if (headingsOnly && !unit.level) return null
            const { label, mark, more } = named[i]!
            const targets = moveTargets(units, i)
            const lifted = drag && i >= drag.index && i < dragEnd
            return (
              <li
                key={i} data-unit={i}
                className={`${unit.level ? `level-${Math.min(unit.level, 3)}` : ''}${lifted ? ' lifted' : ''}${moved === i ? ' moved' : ''}`}
                style={{ marginLeft: `${Math.min(unit.level ? unit.level - 1 : depth, 4) * 1.1}rem` }}
              >
                <span
                  className="grip" aria-hidden="true"
                  onPointerDown={(e) => start(e, i)}
                  onPointerMove={(e) => {
                    if (drag?.pointer !== e.pointerId) return
                    pointerY.current = e.clientY
                    setDrag({ ...drag, ...placeAt(drag.index, e.clientY) })
                  }}
                  onPointerUp={() => finish(true)}
                  onPointerCancel={() => finish(false)}
                />
                <span className="name">
                  <span className={mark ? `hl-${mark}` : ''}>{label}</span>
                  {more > 0 && <span className="hint"> and {more} more {more === 1 ? 'line' : 'lines'}</span>}
                </span>
                <span className="steps">
                  <button disabled={!targets.some((t) => t < i)} aria-label={`Move “${label}” up`} onClick={() => step(i, 'up')}>↑</button>
                  <button disabled={!targets.some((t) => t > i)} aria-label={`Move “${label}” down`} onClick={() => step(i, 'down')}>↓</button>
                </span>
              </li>
            )
          })}
          {drag && drag.target !== null && <li className="drop" style={{ top: drag.line }} aria-hidden="true" />}
        </ol>
      </div>
    </section>
  )
}
