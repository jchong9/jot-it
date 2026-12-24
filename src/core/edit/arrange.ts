import { partOf } from '../parse/blocks.ts'
import { HEADING_DATE, headingText, withoutLead } from '../parse/lines.ts'
import { classifyLine, isUnfinished, type Markup } from '../parse/markup.ts'
import { parseUnits, sectionEnd, type Unit } from '../parse/units.ts'

/** Where a unit may go, as "before unit n". Places that would change what belongs to what are left out. */
export function moveTargets(units: Unit[], index: number): number[] {
  const { level } = units[index]!
  const end = sectionEnd(units, index)
  const targets: number[] = []
  for (let t = 0; t <= units.length; t++) {
    if (t >= index && t <= end) continue
    const next = units[t]
    // A section dropped above loose notes would swallow them.
    if (level && next && !(next.level && next.level <= level)) continue
    // Nothing but a lecture goes above the first lecture.
    if (t === 0 && level !== 1 && units[0]!.level === 1) continue
    targets.push(t)
  }
  return targets
}

/** Moves a unit, with its section, to before unit `target`. */
export function moveUnit(text: string, index: number, target: number): { text: string; index: number } {
  const { lead, units } = parseUnits(text)
  if (!moveTargets(units, index).includes(target)) return { text, index }
  const end = sectionEnd(units, index)
  const moving = units.slice(index, end)
  const at = target > index ? target - moving.length : target
  const order = units.toSpliced(index, moving.length).toSpliced(at, 0, ...moving)
  // Blank lines at the very end of the note stay there.
  const last = units.at(-1)!
  const neighbours = new Map(units.map((u, i) => [u, units[i + 1]]))
  if (order.at(-1) !== last) {
    const tail = last.gap
    last.gap = order.at(-1)!.gap
    order.at(-1)!.gap = tail
  }
  order.forEach((unit, i) => {
    const next = order[i + 1]
    if (next && !unit.gap && neighbours.get(unit) !== next && needsGap(unit, next)) unit.gap = 1
  })
  const lines = [...Array<string>(lead).fill(''), ...order.flatMap((u) => [...u.lines, ...Array<string>(u.gap).fill('')])]
  return { text: lines.join('\n'), index: at }
}

/** Whether two units would run together without a blank line. */
function needsGap(above: Unit, below: Unit): boolean {
  if (below.level) return true
  if (above.kind === 'table' || below.kind === 'table') return true
  if (above.kind === 'code' && below.kind === 'code') return true
  return above.kind === 'text' && below.kind === 'text' && partOf(below.lines[0]!, above.lines[0]!)
}

/** A short name for a unit, and the color it has in the note. */
export function describeUnit(unit: Unit, markup: Markup): { label: string; mark: string | null; more: number } {
  const first = unit.lines[0]!.trim()
  const more = unit.lines.length - 1
  switch (unit.kind) {
    case 'heading':
      return { label: headingText(first).replace(HEADING_DATE, '') || 'Untitled heading', mark: null, more: 0 }
    case 'table': {
      const cells = first.split('|').map((c) => c.trim()).filter(Boolean)
      return { label: cells.length ? `Table: ${cells.join(', ')}` : 'Table', mark: null, more: 0 }
    }
    case 'code': {
      const language = /^[`~]+\s*(\S+)/.exec(first)?.[1]
      return { label: language === 'mermaid' ? 'Diagram' : language ? `Code: ${language}` : 'Code', mark: null, more: 0 }
    }
    case 'formula':
      return { label: `Formula: ${unit.lines.join(' ').replaceAll('$$', '').trim()}`, mark: null, more: 0 }
    case 'text': {
      const image = /^!\[([^\]]*)\]\([^)]*\)$/.exec(first)
      if (image) return { label: `Image: ${image[1]}`, mark: null, more }
      const kind = classifyLine(first, markup)
      const body = withoutLead(first)
      const label = kind === 'key' || kind === 'question' ? body.slice(markup[kind].length).trim() : body
      return { label, mark: kind ?? (isUnfinished(first, markup) ? 'gap' : null), more }
    }
  }
}
