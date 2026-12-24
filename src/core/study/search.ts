import { conceptKey, findConcepts, isShortFor, plainName, splitName } from '../parse/concepts.ts'
import { lectureName, parseLectures } from '../parse/lectures.ts'
import { headingText } from '../parse/lines.ts'
import { classifyLine, type LineKind, literal, type Markup, splitDefinition } from '../parse/markup.ts'
import { fold, type NoteText, saying } from '../parse/text.ts'
import { parseUnits } from '../parse/units.ts'

export interface Found {
  note: string
  /** Where to go: the first line that matches. */
  line: number
  /** The lecture and heading it is under. */
  where: string
  kind: LineKind | 'heading' | 'table' | 'code' | 'formula' | null
  /** The term being defined is what was searched for. */
  term: boolean
  /** How the thought starts, when the match is further down. */
  lead: string | null
  /** The matching lines; long ones are cut by the screen, not here. */
  lines: string[]
}

export interface CourseNotes { course: string; notes: NoteText[] }

/** A name, and whether it is an abbreviation, which is matched whole: "OS" isn't in "cost". */
interface Name { text: string; whole: boolean }
/** The names of each concept that has several, such as BST. */
export type OtherNames = Name[][]
export const otherNames = (notes: NoteText[], markup: Markup): OtherNames =>
  notes.flatMap((n) => findConcepts(n.text, markup)).flatMap((c) => {
    const { long, others } = splitName(c.name)
    return others.length ? [[{ text: fold(long), whole: false }, ...others.map((o) => ({ text: fold(o), whole: isShortFor(o, long) }))]] : []
  })

/** Patterns for each word: as typed, its singular, or the concept's other names. */
function wordsOf(query: string, names: OtherNames): string[][] {
  const typed = [...new Set(fold(query).split(/\s+/).filter(Boolean))].map((w) => {
    const single = conceptKey(w)
    return single !== w && single.length > 2 && w.startsWith(single.slice(0, -1)) ? [w, single] : [w]
  })
  const pattern = ({ text, whole }: Name) =>
    `(?<![\\p{L}\\p{N}])${text.split(/\s+/).map(literal).join('\\s+')}${whole ? 's?(?![\\p{L}\\p{N}])' : ''}`
  const has = (forms: string[], word: string) => [word, `${word}s`, conceptKey(word)].some((w) => forms.includes(w))
  return typed.map((forms) => {
    const same: string[] = []
    let whole = false
    for (const all of names) {
      for (const name of all) {
        const parts = name.text.split(/\s+/)
        if (!parts.some((p) => has(forms, p)) || !parts.every((p) => typed.some((t) => has(t, p)))) continue
        whole ||= name.whole
        same.push(...all.filter((n) => n !== name || n.whole).map(pattern))
      }
    }
    return whole ? same : [...forms.map(literal), ...same]
  })
}

/** Finds thoughts containing every word, in any order. A word may also be in the headings above. */
export function searchNotes(notes: NoteText[], query: string, markup: Markup, names = otherNames(notes, markup)): Found[] {
  const words = wordsOf(query, names).map((forms) => new RegExp(forms.join('|'), 'u'))
  if (!words.length) return []
  const has = (text: string, word: RegExp) => word.test(text)
  const terms: Found[] = []
  const rest: Found[] = []

  for (const { name: note, text } of notes) {
    const lectures = parseLectures(text)
    const { units } = parseUnits(text)
    let section = ''
    for (const unit of units) {
      const start = unit.line
      const lecture = lectures.findLast((l) => l.line <= start)
      if (unit.level === 1) section = ''
      const where = [lecture ? lectureName(lecture) : note, section].filter(Boolean).join(', ')
      if (unit.level > 1) section = plainName(headingText(unit.lines[0]!), markup)
      const shown = unit.lines.map((l) => display(l, unit.kind, markup))
      const folded = shown.map(fold)
      const whole = folded.join('\n')
      const matching = shown.filter((_, i) => words.some((w) => has(folded[i]!, w)))
      const around = `${whole}\n${fold(where)}`
      if (!matching.length || !words.every((w) => has(around, w))) continue
      const first = shown.indexOf(matching[0]!)
      const kind = unit.kind === 'text' ? classifyLine(unit.lines[first]!, markup) : unit.kind
      const term = kind === 'definition' ? fold(plainName(splitDefinition(unit.lines[first]!, markup)!.term, markup)) : ''
      const found: Found = {
        note, line: start + first, where, kind, term: !!term && words.every((w) => has(term, w)),
        lead: first > 0 && unit.kind === 'text' ? shown[0]! : null, lines: matching,
      }
      ;(found.term ? terms : rest).push(found)
    }
  }
  return [...terms, ...rest]
}

/** The same search with likely typing mistakes corrected to words from the notes, or null. */
export function correct(notes: NoteText[], query: string): string | null {
  const text = notes.map((n) => fold(n.text)).join('\n')
  const count = new Map<string, number>()
  for (const [word] of text.matchAll(/\p{L}{3,}/gu)) count.set(word, (count.get(word) ?? 0) + 1)
  let changed = false
  const words = query.trim().split(/\s+/).map((typed) => {
    const word = fold(typed)
    if (word.length < 4 || text.includes(word)) return typed
    let best: { word: string; off: number } | null = null
    for (const [known, times] of count) {
      const off = mistakes(word, known, word.length > 7 ? 2 : 1)
      if (off !== null && (!best || off < best.off || (off === best.off && times > count.get(best.word)!))) best = { word: known, off }
    }
    if (best) changed = true
    return best?.word ?? typed
  })
  return changed ? words.join(' ') : null
}

/** How many letters are missing, extra, wrong or swapped; null when more than `most`. */
function mistakes(a: string, b: string, most: number): number | null {
  if (Math.abs(a.length - b.length) > most) return null
  let before: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      row[j] = Math.min(row[j - 1]! + 1, last[j]! + 1, last[j - 1]! + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, before[j - 2]! + 1)
    }
    before = last
    last = row
  }
  return last[b.length]! <= most ? last[b.length]! : null
}

/** What a line says, without the symbols around it. */
function display(line: string, kind: string, markup: Markup): string {
  if (kind === 'code' || kind === 'formula') return line.trim()
  if (kind === 'heading') return plainName(headingText(line), markup)
  if (kind === 'table') return /^[\s|:-]+$/.test(line) ? '' : plainName(line.split(/(?<!\\)\|/).map((c) => c.trim()).filter(Boolean).join(', '), markup)
  return saying(line, markup)
}

/** Splits text so that the searched words can be highlighted. */
export function highlight(text: string, query: string, names: OtherNames = []): { text: string; hit: boolean }[] {
  const forms = wordsOf(query, names).flat().sort((a, b) => b.length - a.length)
  if (!forms.length) return [{ text, hit: false }]
  const out: { text: string; hit: boolean }[] = []
  const shown = text.normalize('NFC')
  let at = 0
  for (const m of fold(text).matchAll(new RegExp(forms.join('|'), 'gu'))) {
    if (m.index > at) out.push({ text: shown.slice(at, m.index), hit: false })
    at = m.index + m[0].length
    out.push({ text: shown.slice(m.index, at), hit: true })
  }
  if (at < shown.length) out.push({ text: shown.slice(at), hit: false })
  return out
}
