import { parseBlocks } from '../parse/blocks.ts'
import { bestName, findConcepts, keysFor } from '../parse/concepts.ts'
import { parseLectures } from '../parse/lectures.ts'
import { headingText, indentOf } from '../parse/lines.ts'
import { classifyLine, type Markup, splitQuestion } from '../parse/markup.ts'
import { bare, isAnswered, type NoteText, type Place } from '../parse/text.ts'
import { belowFinder, isMaterial, parseUnits } from '../parse/units.ts'

/** `material` is a table, code, formula, diagram or picture; `other` is anything not marked. */
export type PointKind = 'key' | 'question' | 'material' | 'other'
export interface Point extends Place {
  kind: PointKind
  text: string
  /** For questions; null when still open. */
  answer: string | null
  /** The first line exactly as written. */
  raw: string
}
export interface Section extends Place { heading: string | null; level: number; points: Point[] }
export interface LectureOverview extends Place {
  title: string
  number: number | null
  date: string | null
  sections: Section[]
  /** How many definitions it has. They are listed in the glossary. */
  definitions: number
}
export interface GlossaryEntry { name: string; meanings: (Place & { text: string; lecture: string })[] }
export interface Overview { lectures: LectureOverview[]; glossary: GlossaryEntry[] }

/** Sorts a whole course's notes by kind, in the order of its notes. Nothing is reworded. */
export function buildOverview(notes: NoteText[], markup: Markup): Overview {
  const lectures: LectureOverview[] = []
  const glossary = new Map<string, GlossaryEntry>()
  const keyOf = keysFor(notes.flatMap((n) => findConcepts(n.text, markup)))

  for (const { name: note, text } of notes) {
    const lines = text.split('\n')
    const own: LectureOverview[] = parseLectures(text).map((l) => ({ ...l, note, definitions: 0, sections: [{ note, line: l.line, heading: null, level: 1, points: [] }] }))
    // Notes above the first lecture heading, or without one, go under the note's own name.
    const loose: LectureOverview = { note, line: 1, title: note, number: null, date: null, definitions: 0, sections: [{ note, line: 1, heading: null, level: 1, points: [] }] }
    const lectureAt = (line: number) => own.findLast((l) => l.line <= line) ?? loose

    const { units } = parseUnits(text)
    const belowOf = belowFinder(lines, units)
    for (const { level, line, lines: [first] } of units) {
      if (level > 1) lectureAt(line).sections.push({ note, line, heading: headingText(first!), level, points: [] })
    }
    const add = (kind: PointKind, line: number, value: string, answer: string | null = null) =>
      lectureAt(line).sections.findLast((s) => s.line <= line)!.points.push({ kind, note, line, text: value, answer, raw: lines[line - 1]! })

    /** Lines already shown as part of something. */
    const covered = new Set<number>()
    for (const block of parseBlocks(text, markup)) {
      if ((block.kind !== 'key' && block.kind !== 'question') || covered.has(block.line)) continue
      const all = [block.line, ...block.parts]
      all.forEach((n) => covered.add(n)) // a key point inside another is shown with it
      const { below, material } = belowOf(block)
      if (material !== null) covered.add(material)
      const line = lines[block.line - 1]!
      if (block.kind === 'key') add('key', block.line, [bare(line, markup), ...below].join('\n'))
      else {
        const { question, answer } = splitQuestion(line, markup)!
        const full = [...(answer ? [answer] : []), ...below].join('\n')
        // Follow-up questions are shown even when the first is still open.
        add('question', block.line, question, isAnswered(lines, block, markup) || below.length ? full : null)
      }
    }
    units.forEach((unit) => {
      const { line } = unit
      if (unit.level || covered.has(line)) return
      if (isMaterial(unit)) add('material', line, unit.lines.join('\n'))
      // Definitions are in the glossary.
      else if (classifyLine(unit.lines[0]!, markup) !== 'definition') {
        const margin = indentOf(unit.lines[0]!).length
        add('other', line, [bare(unit.lines[0]!, markup), ...unit.lines.slice(1).map((l) => l.slice(Math.min(margin, indentOf(l).length)))].join('\n'))
      }
    })

    for (const c of findConcepts(text, markup)) {
      if (!c.meaning) continue
      const key = keyOf(c.name)
      lectureAt(c.line).definitions++
      const entry = glossary.get(key) ?? { name: c.name, meanings: [] }
      entry.name = bestName([entry.name, c.name], key)
      if (!entry.meanings.some((m) => m.text === c.meaning)) entry.meanings.push({ note, line: c.line, text: c.meaning, lecture: lectureAt(c.line).title })
      glossary.set(key, entry)
    }
    if (loose.sections.some((s) => s.points.length) || (!own.length && text.trim())) lectures.push(loose)
    lectures.push(...own)
  }
  for (const lecture of lectures) {
    lecture.sections = lecture.sections.filter((s) => s.points.length)
    for (const s of lecture.sections) s.points.sort((a, b) => a.line - b.line)
  }
  return { lectures, glossary: [...glossary.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })) }
}
