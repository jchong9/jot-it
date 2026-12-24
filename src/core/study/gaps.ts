import { parseBlocks, partOf } from '../parse/blocks.ts'
import { findConcepts, keysFor, longFor } from '../parse/concepts.ts'
import { parseLectures } from '../parse/lectures.ts'
import { headingText } from '../parse/lines.ts'
import { fencedLines, hideCode, isUnfinished, linkName, markLine, type Markup } from '../parse/markup.ts'
import { findTables } from '../parse/tables.ts'
import { bare, isAnswered, type NoteText } from '../parse/text.ts'
import { parseUnits, sectionEnd } from '../parse/units.ts'

export type Rule = 'unfinished' | 'question' | 'meaning' | 'undefined' | 'empty' | 'dangling' | 'short' | 'missing-lecture'

export interface Gap {
  /** Built from the wording, so a dismissed gap stays dismissed when moved, and returns if reworded. */
  id: string
  rule: Rule
  note: string
  line: number
  /** What was written, without its marker. */
  text: string
  /** Only a possible problem. */
  hint: boolean
  /** For a concept with no definition: its name. */
  concept?: string
  /** The definition that name may be short for. */
  long?: { name: string; note: string; line: number }
}

/** Only words that can hardly end a finished thought. Lowercase only: AND and OR are fine in logic notes. */
const DANGLING = /(?:^|\s)(?:and|or|but|because|since|therefore|whereas|the|an|than|if)$/
const SHORT = 5

export function findGaps(notes: NoteText[], markup: Markup): Gap[] {
  const gaps: Gap[] = []
  const concepts = notes.flatMap((n) => findConcepts(n.text, markup).map((c) => ({ name: c.name, note: n.name, line: c.line })))
  const keyOf = keysFor(concepts)
  const defined = new Set(concepts.map((c) => keyOf(c.name)))
  const missing = new Set<string>()

  for (const { name: note, text } of notes) {
    const lines = text.split('\n')
    const fenced = fencedLines(text)
    const inTable = new Set(findTables(text, fenced).flatMap((t) => range(t.from, t.to)))
    const blocks = new Map(parseBlocks(text, markup, fenced).map((b) => [b.line, b]))
    const found: Gap[] = []
    const add = (rule: Rule, line: number, value: string, extra: Partial<Gap> = {}) =>
      found.push({ id: `${rule}:${value.toLowerCase().replace(/\s+/g, ' ').trim()}`, rule, note, line, text: value, hint: false, ...extra })

    // Headings, code and formulas, by unit.
    const skip = new Set<number>()
    const { units } = parseUnits(text)
    units.forEach((unit, i) => {
      const at = unit.line
      if (unit.kind === 'code' || unit.kind === 'formula') range(at, at + unit.lines.length - 1).forEach((n) => skip.add(n))
      if (unit.level) {
        const title = headingText(unit.lines[0]!) || 'Untitled heading'
        const end = sectionEnd(units, i)
        const inside = units.slice(i + 1, end)
        if (!inside.length) add('empty', at, title)
        else if (!inside.some((u) => u.level || u.kind !== 'text') && words(inside.flatMap((u) => u.lines)) < SHORT) add('short', at, title, { hint: true })
      }
    })

    lines.forEach((line, i) => {
      const number = i + 1
      if (!line.trim() || skip.has(number)) return
      const plain = hideCode(line)
      for (const m of markLine(line, markup)) {
        if (m.type !== 'link') continue
        const concept = linkName(line.slice(m.from, m.to), markup).trim()
        const key = keyOf(concept)
        if (!key || defined.has(key) || missing.has(key)) continue
        missing.add(key)
        add('undefined', number, concept, { id: `undefined:${key}`, concept, long: longFor(concept, concepts) })
      }
      // At most one of these per line: the most specific.
      if (isUnfinished(line, markup)) {
        const cells = line.split('|').map((c) => c.trim()).filter(Boolean)
        return void add('unfinished', number, inTable.has(number) ? cells.join(', ') : bare(line, markup))
      }
      if (inTable.has(number) || /^#{1,6}\s/.test(line)) return
      const block = blocks.get(number)
      if (block?.kind === 'question' && !isAnswered(lines, block, markup)) return void add('question', number, bare(line, markup))
      const next = lines[i + 1]
      if (next !== undefined && partOf(next, line)) return // the bullets finish the thought
      if (/(?:\.\.\.|…)\s*$/.test(plain) || DANGLING.test(plain.trimEnd())) add('dangling', number, bare(line, markup))
    })
    for (const c of findConcepts(text, markup)) if (!c.meaning) add('meaning', c.line, c.name)
    gaps.push(...found.sort((a, b) => a.line - b.line))
  }

  // Lecture numbers are checked across the whole course.
  const numbered = notes.flatMap((n) => parseLectures(n.text).map((l) => ({ ...l, note: n.name }))).filter((l) => l.number !== null)
  const have = new Set(numbered.map((l) => l.number!))
  for (let n = 1; n < Math.max(0, ...have); n++) {
    if (have.has(n)) continue
    const after = numbered.filter((l) => l.number! > n).sort((a, b) => a.number! - b.number!)[0]!
    gaps.push({ id: `missing-lecture:${n}`, rule: 'missing-lecture', note: after.note, line: after.line, text: `Lecture ${n}`, hint: true })
  }
  return gaps
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const words = (lines: string[]) => lines.join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
