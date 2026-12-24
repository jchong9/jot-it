import { parseBlocks } from '../parse/blocks.ts'
import { bestName, conceptKey, displayName, findConcepts, keysFor, splitName } from '../parse/concepts.ts'
import { lectureFinder } from '../parse/lectures.ts'
import type { Markup } from '../parse/markup.ts'
import { nameFinder } from '../parse/nameFinder.ts'
import { type NoteText, saying } from '../parse/text.ts'
import { parseUnits } from '../parse/units.ts'

export interface Mention { note: string; line: number; text: string; lecture: string }
export interface MapConcept {
  key: string
  name: string
  /** Its other names, besides a short one already in `name`. */
  also: string[]
  /** Empty when it is linked to but never defined. */
  meanings: Mention[]
  /** The lecture that defines it, or first mentions it. */
  home: string
  /** Every other line that names it, in order. */
  mentions: Mention[]
}
export interface Connection {
  a: string
  b: string
  /** `linked` when you made the link yourself; `mentioned` when they are only named together. */
  kind: 'linked' | 'mentioned'
  /** The lines that connect them. */
  why: Mention[]
}
export interface MapLecture { id: string; name: string; note: string; line: number }
export interface CourseMap { lectures: MapLecture[]; concepts: MapConcept[]; connections: Connection[]; /** A concept's key, from any of its names. */ keyOf: (name: string) => string }

/** A thought naming more concepts than this is a list, not a relationship. */
const MOST = 5

export function buildMap(notes: NoteText[], markup: Markup): CourseMap {
  const lectures: MapLecture[] = []
  const concepts = new Map<string, MapConcept>()
  const connections = new Map<string, Connection>()
  const defined = new Map<string, string>()
  const all = notes.flatMap((n) => findConcepts(n.text, markup))
  const keyOf = keysFor(all)
  const also = new Map<string, string[]>()
  for (const key of new Set(all.map((c) => keyOf(c.name)))) {
    const names = all.map((c) => c.name).filter((n) => keyOf(n) === key)
    const best = bestName(names, key)
    const { long, short } = splitName(best)
    defined.set(key, displayName(best))
    const others = new Map(names.flatMap((n) => [splitName(n).long, ...splitName(n).others]).map((n) => [conceptKey(n), n]))
    also.set(key, [...others].filter(([k]) => k !== conceptKey(long) && (short === null || k !== conceptKey(short)) && keyOf(k) === key).map(([, n]) => n))
  }
  const named = nameFinder(all.map((c) => c.name), keyOf, markup)

  for (const { name: note, text } of notes) {
    const lines = text.split('\n')
    const { own, loose, at: lectureAt } = lectureFinder(note, text)
    const mention = (line: number, value = saying(lines[line - 1]!, markup)): Mention =>
      ({ note, line, text: value, lecture: lectureAt(line).name })
    const concept = (key: string, name: string, line: number) => {
      let c = concepts.get(key)
      if (!c) concepts.set(key, c = { key, name, also: also.get(key) ?? [], meanings: [], home: lectureAt(line).id, mentions: [] })
      return c
    }

    // Which definition each line belongs to: the innermost one.
    const subject = new Map<number, { key: string; line: number }>()
    const meanings = new Map(findConcepts(text, markup).map((c) => [c.line, c]))
    for (const block of parseBlocks(text, markup)) {
      const c = meanings.get(block.line)
      if (c) for (const n of [block.line, ...block.parts]) subject.set(n, { key: keyOf(c.name), line: c.line })
    }

    const { units } = parseUnits(text)
    for (const unit of units) {
      const start = unit.line
      if (unit.kind === 'code' || unit.kind === 'formula') continue
      /** Concepts named by thoughts here that aren't about a definition. */
      const together = new Map<string, { line: number; linked: boolean }>()
      unit.lines.forEach((line, i) => {
        const number = start + i
        const about = subject.get(number)
        const c = meanings.get(number)
        if (c) {
          const entry = concept(about!.key, c.name, number)
          if (!entry.meanings.length) entry.home = lectureAt(number).id
          entry.name = defined.get(about!.key)!
          entry.meanings.push(mention(number, c.meaning))
        }
        for (const [key, { name, linked }] of named(line)) {
          if (key === about?.key) continue
          concept(key, defined.get(key) ?? name, number).mentions.push(mention(number))
          if (about) connect(about.key, key, linked, mention(number))
          else if (!together.get(key)?.linked) together.set(key, { line: together.get(key)?.line ?? number, linked })
        }
      })
      if (unit.kind !== 'text' || together.size > MOST) continue
      const all = [...together]
      all.forEach(([a, one], i) => all.slice(i + 1).forEach(([b, two]) =>
        connect(a, b, one.linked || two.linked, mention(Math.max(one.line, two.line)))))
    }
    if ([...concepts.values()].some((c) => c.home === loose.id) || !own.length) lectures.push(loose)
    lectures.push(...own)
  }
  return { lectures, concepts: [...concepts.values()], connections: [...connections.values()], keyOf }

  function connect(a: string, b: string, linked: boolean, why: Mention) {
    const id = [a, b].sort().join('\n')
    const old = connections.get(id)
    if (!old) return void connections.set(id, { a, b, kind: linked ? 'linked' : 'mentioned', why: [why] })
    if (linked) old.kind = 'linked'
    if (!old.why.some((w) => w.note === why.note && w.line === why.line)) old.why.push(why)
  }
}

