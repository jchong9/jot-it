import { type Block, partOf } from './blocks.ts'
import { indentOf } from './lines.ts'
import { fencedLines } from './markup.ts'
import { findTables } from './tables.ts'

/** One thing that moves as a whole: a heading, or a thought with its bullets, a table, or a code block. */
export interface Unit {
  /** 1 is a lecture; 0 is not a heading. */
  level: number
  kind: 'heading' | 'text' | 'table' | 'code' | 'formula'
  /** 1-based, in the text it was read from */
  line: number
  lines: string[]
  /** Blank lines that follow it. */
  gap: number
}

export interface Parsed { lead: number; units: Unit[] }

export function parseUnits(text: string): Parsed {
  const lines = text.split('\n')
  const fenced = fencedLines(text)
  const tables = new Map(findTables(text, fenced).map((t) => [t.from - 1, t.to]))
  const units: Unit[] = []
  let lead = 0
  for (let i = 0; i < lines.length;) {
    const line = lines[i]!
    if (!line.trim() && !fenced.has(i + 1)) {
      if (units.length) units.at(-1)!.gap++
      else lead++
      i++
      continue
    }
    let end = i + 1
    let kind: Unit['kind'] = 'text'
    let level = 0
    if (fenced.has(i + 1)) {
      kind = 'code'
      while (end < lines.length && fenced.has(end + 1)) end++
    } else if (tables.has(i)) {
      kind = 'table'
      end = tables.get(i)!
    } else if (/^\s*\$\$/.test(line)) {
      kind = 'formula'
      if (!(line.trim().length > 4 && line.trim().endsWith('$$'))) {
        while (end < lines.length && !lines[end]!.trim().endsWith('$$')) end++
        end = Math.min(lines.length, end + 1)
      }
    } else if (/^#{1,6}(?:\s|$)/.test(line)) {
      kind = 'heading'
      level = /^#+/.exec(line)![0].length
    } else {
      while (end < lines.length && !fenced.has(end + 1) && !tables.has(end) && partOf(lines[end]!, line)) end++
    }
    units.push({ level, kind, line: i + 1, lines: lines.slice(i, end), gap: 0 })
    i = end
  }
  return { lead, units }
}

/** The position after everything that moves with this unit. A heading takes its whole section. */
export function sectionEnd(units: Unit[], index: number): number {
  const { level } = units[index]!
  if (!level) return index + 1
  const next = units.findIndex((u, i) => i > index && u.level > 0 && u.level <= level)
  return next < 0 ? units.length : next
}

/** A table, code, formula, diagram or picture. */
export const isMaterial = (unit: Unit | undefined) =>
  !!unit && (['table', 'code', 'formula'].includes(unit.kind) || /^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(unit.lines[0]!))

/** What belongs to a marked line: its bullets, and after "Compare them:" the table, code, formula or picture that follows. */
export function belowFinder(lines: string[], units: Unit[]) {
  return (block: Block): { below: string[]; /** The first line of the material, if any */ material: number | null } => {
    const parts = block.parts.map((n) => lines[n - 1]!)
    const margin = Math.min(...parts.map((p) => indentOf(p).length))
    const below = parts.map((p) => p.slice(margin))
    const unit = units.findIndex((u) => u.line === block.line)
    const last = block.parts.at(-1) ?? block.line
    if (unit < 0 || !/:\s*$/.test(lines[last - 1]!) || units[unit]!.gap > 1 || !isMaterial(units[unit + 1])) return { below, material: null }
    return { below: [...below, '', ...units[unit + 1]!.lines], material: units[unit + 1]!.line }
  }
}
