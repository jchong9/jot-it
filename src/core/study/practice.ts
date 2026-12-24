import { parseBlocks } from '../parse/blocks.ts'
import { findConcepts } from '../parse/concepts.ts'
import { lectureFinder } from '../parse/lectures.ts'
import { isUnfinished, linkName, markLine, type Markup, splitQuestion } from '../parse/markup.ts'
import { nameFinder } from '../parse/nameFinder.ts'
import { bare, isAnswered, type NoteText, type Place } from '../parse/text.ts'
import { belowFinder, parseUnits } from '../parse/units.ts'
import type { Result, Results } from '../sync/results.ts'
import type { CourseMap } from './map.ts'

export type CardKind = 'term' | 'question' | 'blank'
export interface CardPlace extends Place { lecture: { id: string; name: string } }
export interface Card {
  /** Stays the same when only the answer is edited. */
  key: string
  /** Changes with any of its wording, which starts its history over. */
  id: string
  kind: CardKind
  prompt: string
  answers: (CardPlace & { text: string })[]
  /** The term it asks for or about. */
  name: string | null
  also: string[]
  /** The concepts it asks about, and every concept it names. */
  about: string[]
  names: Set<string>
}
export interface Deck {
  cards: Card[]
  /** Key points that name no defined concept, so there is nothing to blank out. */
  unnamed: (Place & { text: string })[]
  /** How many can't be cards until they are finished. */
  waiting: number
}

const BLANK = '\\_\\_\\_\\_\\_\\_'

/** Makes cards from a course's notes. `reversed` asks for the term instead of its meaning. */
export function buildDeck(notes: NoteText[], markup: Markup, map: CourseMap, reversed = false): Deck {
  const cards = new Map<string, Card>()
  const unnamed: Deck['unnamed'] = []
  let waiting = 0
  const all = notes.flatMap((n) => findConcepts(n.text, markup))
  const defined = new Set(all.map((c) => map.keyOf(c.name)))
  const named = nameFinder(all.map((c) => c.name), map.keyOf, markup)
  const concepts = new Map(map.concepts.map((c) => [c.key, c]))

  const namesIn = (text: string) => text.split('\n').flatMap((line) => [...named(line).keys()])
  /** Without link brackets, and with one concept's names blanked out. */
  const cover = (text: string, hidden: string | null = null) => text.split('\n').map((line) => {
    const hide = (hidden !== null && named(line).get(hidden)?.spots) || []
    const edits = [
      ...hide.map(([from, to]) => ({ from, to, text: BLANK })),
      ...markLine(line, markup).filter((m) => m.type === 'link' && !hide.some(([from]) => from === m.from))
        .map((m) => ({ from: m.from, to: m.to, text: linkName(line.slice(m.from, m.to), markup) })),
    ].sort((a, b) => b.from - a.from)
    return edits.reduce((out, e) => out.slice(0, e.from) + e.text + out.slice(e.to), line)
  }).join('\n')
  const same = (text: string) => cover(text).toLowerCase().replace(/\s+/g, ' ').trim()

  const add = (kind: CardKind, front: string, card: Pick<Card, 'prompt' | 'name' | 'also' | 'about'>, text: string, place: CardPlace) => {
    const key = `${kind}${kind === 'term' && reversed ? '-reversed' : ''}:${same(front)}`
    const old = cards.get(key)
    if (!old) cards.set(key, { ...card, key, id: '', kind, answers: [{ ...place, text }], names: new Set([...card.about, ...namesIn(`${front}\n${text}`)]) })
    else {
      // Defined or asked twice: one card with both answers.
      if (kind === 'term' && reversed && !old.answers.some((a) => same(a.text) === same(text))) old.prompt += `\n\n${card.prompt}`
      old.answers.push({ ...place, text })
      for (const name of namesIn(text)) old.names.add(name)
    }
  }

  for (const { name: note, text } of notes) {
    const lines = text.split('\n')
    const { at: lectureAt } = lectureFinder(note, text)
    const below = belowFinder(lines, parseUnits(text).units)
    const meanings = new Map(findConcepts(text, markup).map((c) => [c.line, c]))
    const unfinished = (value: string) => value.split('\n').filter((l) => l.trim()).every((l) => isUnfinished(l, markup))

    for (const block of parseBlocks(text, markup)) {
      const place = { note, line: block.line, lecture: lectureAt(block.line) }
      const line = lines[block.line - 1]!
      if (block.kind === 'definition') {
        const c = meanings.get(block.line)
        const concept = c && concepts.get(map.keyOf(c.name))
        if (!c || !concept) continue
        if (unfinished(c.meaning)) { waiting++; continue }
        const { key, name, also } = concept
        add('term', key, { prompt: reversed ? cover(c.meaning, key) : name, name, also, about: [key] }, c.meaning, place)
      } else if (block.kind === 'question') {
        const { question, answer } = splitQuestion(line, markup)!
        const full = [...(answer ? [answer] : []), ...below(block).below].join('\n')
        if (!question.trim()) continue
        if (!isAnswered(lines, block, markup) || unfinished(full)) { waiting++; continue }
        add('question', question, { prompt: cover(question), name: null, also: [], about: namesIn(question) }, full, place)
      } else if (block.kind === 'key') {
        const first = bare(line, markup)
        if (!first) continue
        if (isUnfinished(line, markup)) { waiting++; continue }
        const full = [first, ...below(block).below].join('\n')
        // The concept you linked is the likelier point; otherwise the first one named.
        const found = full.split('\n').flatMap((l) => [...named(l)]).filter(([key]) => defined.has(key) && concepts.has(key))
        const key = (found.find(([, f]) => f.linked) ?? found[0])?.[0]
        const prompt = key === undefined ? '' : cover(full, key)
        if (key === undefined || (prompt.replaceAll(BLANK, '').match(/[\p{L}\p{N}]+/gu) ?? []).length < 2) {
          unnamed.push({ note, line: block.line, text: first })
          continue
        }
        const { name, also } = concepts.get(key)!
        add('blank', full, { prompt, name, also, about: [key] }, full, place)
      }
    }
  }
  for (const card of cards.values()) card.id = digest([card.key, ...new Set(card.answers.map((a) => same(a.text)))].join('\n'))
  return { cards: [...cards.values()], unnamed, waiting }
}

/** `lecture:<id>`, `concept:<key>`, or '' for the whole course. A concept brings the ones it connects to. */
export function inScope(cards: Card[], scope: string, map: CourseMap): Card[] {
  const value = scope.slice(scope.indexOf(':') + 1)
  if (scope.startsWith('lecture:')) return cards.filter((c) => c.answers.some((a) => a.lecture.id === value))
  if (!scope.startsWith('concept:')) return cards
  const near = new Set([value, ...map.connections.flatMap((c) => (c.a === value ? [c.b] : c.b === value ? [c.a] : []))])
  return cards.filter((c) => c.names.has(value) || c.about.some((k) => near.has(k)))
}

export const ROUND = 20

/** The next cards to practice: missed ones first, then new ones, then those not seen for longest. */
export function nextRound(cards: Card[], results: Results, seed: string, size = ROUND): Card[] {
  const rank = (c: Card) => { const r = results[c.id]; return !r ? 1 : r.got ? 2 : 0 }
  const at = (c: Card) => results[c.id]?.at ?? ''
  const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  const picked = [...cards].sort((a, b) => rank(a) - rank(b) || order(at(a), at(b))).slice(0, size)
  // New cards follow the notes. The others are mixed, so you don't learn their order.
  const mixed = new Map(picked.map((c) => [c, rank(c) === 1 ? '' : digest(seed + c.id)]))
  return picked.sort((a, b) => rank(a) - rank(b) || order(mixed.get(a)!, mixed.get(b)!))
}

export type Standing = 'missed' | 'some' | 'got' | 'new'
/** How the cards about one concept went the last time. */
export interface Progress { standing: Standing; got: number; missed: number; total: number; /** When one was last practiced, or '' */ at: string }

/** How well each concept is known. A definition asked both ways is one card, and its latest result counts. */
export function progressOf(cards: Card[], results: Results): Map<string, Progress> {
  const asked = new Map<string, { about: string[]; result: Result | undefined }>()
  for (const card of cards) {
    const id = card.kind === 'term' ? `term:${card.about[0]}` : card.key
    const result = results[card.id]
    const old = asked.get(id)
    if (!old) asked.set(id, { about: card.about, result })
    else if (result && (!old.result || result.at > old.result.at)) old.result = result
  }
  const progress = new Map<string, Progress>()
  for (const { about, result } of asked.values()) {
    for (const key of new Set(about)) {
      const p = progress.get(key) ?? { standing: 'new', got: 0, missed: 0, total: 0, at: '' }
      progress.set(key, p)
      p.total++
      if (!result) continue
      if (result.got) p.got++
      else p.missed++
      if (result.at > p.at) p.at = result.at
    }
  }
  for (const p of progress.values()) p.standing = p.missed ? 'missed' : p.got === p.total ? 'got' : p.got ? 'some' : 'new'
  return progress
}

/** A short stand-in for a text (cyrb53). Only has to be unlikely to repeat within a course. */
function digest(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761)
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0')
}
