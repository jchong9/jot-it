import { LEAD } from './lines.ts'

export type LineKind = 'definition' | 'key' | 'question'

/** The text you type to mark up a note. */
export interface Markup {
  definition: string
  key: string
  question: string
  linkOpen: string
  linkClose: string
  unfinished: string[]
  ignoreCase: boolean
}

export const DEFAULT_MARKUP: Markup = {
  definition: '::',
  key: '!',
  question: '?',
  linkOpen: '[[',
  linkClose: ']]',
  unfinished: ['???', 'TODO', 'TBD'],
  ignoreCase: false,
}

export interface Mark { from: number; to: number; type: LineKind | 'link' | 'gap' | 'symbol' }

const MAX_LENGTH = 20

const FIELDS = {
  definition: 'definitions', key: 'key points', question: 'questions',
  linkOpen: 'the start of a link', linkClose: 'the end of a link', unfinished: 'unfinished thoughts',
}
export type MarkupField = keyof typeof FIELDS

/** What to change about each marker that can't be used. */
export function markupProblems(markup: Markup): Partial<Record<MarkupField, string>> {
  const problems: Partial<Record<MarkupField, string>> = {}
  const names = Object.keys(FIELDS) as MarkupField[]
  const markers = (name: MarkupField) => [markup[name]].flat()
  for (const name of names) {
    const mine = markers(name)
    // The end of a link may be anything, as it only counts after a start.
    const other = name === 'linkClose' ? undefined : names.find((o) => o !== name && o !== 'linkClose'
      && markers(o).some((m) => m && mine.some((n) => n.toLowerCase() === m.toLowerCase())))
    if (mine.some((m) => !m)) problems[name] = 'Enter a marker'
    else if (mine.some((m) => m.length > MAX_LENGTH)) problems[name] = `Use ${MAX_LENGTH} characters or fewer`
    else if (mine.some((m) => /[\r\n]/.test(m))) problems[name] = 'Keep it on one line'
    else if ((name === 'key' || name === 'question') && /^(?:#{1,6}|[-*+>]|\d+[.)])$/.test(markup[name])) {
      problems[name] = 'Already makes a heading, list or quote'
    } else if (other) problems[name] = `Also used for ${FIELDS[other]}`
  }
  return problems
}

/** Without stray spaces, blanks or repeats. */
export const tidyMarkup = (m: Markup): Markup => ({
  definition: m.definition.trim(), key: m.key.trim(), question: m.question.trim(),
  linkOpen: m.linkOpen.trim(), linkClose: m.linkClose.trim(),
  unfinished: [...new Set(m.unfinished.map((u) => u.trim()).filter(Boolean))],
  ignoreCase: m.ignoreCase,
})

/** Returns tidied markup, or throws an error that explains what to change. */
export function checkMarkup(value: unknown): Markup {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const text = (raw: unknown) => (typeof raw === 'string' ? raw : '')
  if (!Array.isArray(input.unfinished) || input.unfinished.some((m) => typeof m !== 'string')) throw new Error('List the markers for unfinished thoughts.')
  if (typeof input.ignoreCase !== 'boolean') throw new Error('Choose whether to ignore capitals.')
  const markup = tidyMarkup({
    definition: text(input.definition), key: text(input.key), question: text(input.question),
    linkOpen: text(input.linkOpen), linkClose: text(input.linkClose),
    unfinished: input.unfinished as string[], ignoreCase: input.ignoreCase,
  })
  const [first] = Object.entries(markupProblems(markup)) as [MarkupField, string][]
  if (first) throw new Error(`Check the marker for ${FIELDS[first[0]]}. ${first[1]}.`)
  return markup
}

/** Text to be matched exactly inside a pattern. A hyphen needs no escape, and may not have one. */
export const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')

interface Patterns { definition: RegExp; key: RegExp; question: RegExp; link: RegExp; unfinished: RegExp | null }
const compiled = new WeakMap<Markup, Patterns>()

function patterns(markup: Markup): Patterns {
  let found = compiled.get(markup)
  if (found) return found
  const flags = markup.ignoreCase ? 'iu' : 'u'
  // Word-like markers match whole words only, so "TODO" is not found in "TODOS".
  const letter = '[\\p{L}\\p{N}_]'
  const whole = (text: string) =>
    (new RegExp(`^${letter}`, 'u').test(text) ? `(?<!${letter})` : '') + literal(text) +
    (new RegExp(`${letter}$`, 'u').test(text) ? `(?!${letter})` : '')
  found = {
    definition: new RegExp(`^(\\S.*?)\\s+(${literal(markup.definition)})(?=\\s|$)`, flags),
    key: new RegExp(`^${literal(markup.key)}\\s+`, flags),
    question: new RegExp(`^${literal(markup.question)}\\s+`, flags),
    link: new RegExp(`${literal(markup.linkOpen)}(?=\\S)(.+?)${literal(markup.linkClose)}`, `g${flags}`),
    unfinished: markup.unfinished.length ? new RegExp(markup.unfinished.map(whole).join('|'), flags) : null,
  }
  compiled.set(markup, found)
  return found
}

/** Blanks out inline code and formulas, where symbols like [[ and ??? are not markup. Keeps every position. */
export function hideCode(line: string): string {
  const blank = (match: string) => '\0'.repeat(match.length)
  return line.replace(/(`+)(?!`).+?(?<!`)\1(?!`)/g, blank).replace(/\$(?![\s$])[^$]*?(?<![\s$])\$(?!\d)/g, blank)
}

/** What the markup on a line means. Leading list bullets are ignored. */
export function classifyLine(line: string, markup: Markup): LineKind | null {
  const body = LEAD.exec(hideCode(line))?.[2] ?? ''
  const p = patterns(markup)
  if (p.key.test(body)) return 'key'
  if (p.question.test(body)) return 'question'
  if (p.definition.test(body)) return 'definition'
  return null
}

export function isUnfinished(line: string, markup: Markup): boolean {
  return patterns(markup).unfinished?.test(hideCode(line)) ?? false
}

export function splitDefinition(line: string, markup: Markup): { term: string; meaning: string } | null {
  if (classifyLine(line, markup) !== 'definition') return null
  const body = LEAD.exec(line)![2]!
  const found = patterns(markup).definition.exec(LEAD.exec(hideCode(line))![2]!)!
  return { term: body.slice(0, found[1]!.length), meaning: body.slice(found[0].length).trim() }
}

/** A question, and its answer if one follows on the same line ('' when only the marker is there). */
export function splitQuestion(line: string, markup: Markup): { question: string; answer: string | null } | null {
  if (classifyLine(line, markup) !== 'question') return null
  const p = patterns(markup)
  const start = LEAD.exec(line)![1]!.length
  const from = start + p.question.exec(hideCode(line).slice(start))![0].length
  const found = p.definition.exec(hideCode(line).slice(from))
  if (!found) return { question: line.slice(from).trimEnd(), answer: null }
  return { question: line.slice(from, from + found[1]!.length), answer: line.slice(from + found[0].length).trim() }
}

/** The parts of a line to highlight, outermost first. */
export function markLine(line: string, markup: Markup): Mark[] {
  const p = patterns(markup)
  const plain = hideCode(line)
  const [, lead = '', body = ''] = LEAD.exec(plain) ?? []
  const start = lead.length
  const end = line.trimEnd().length
  const marks: Mark[] = []
  const kind = classifyLine(line, markup)
  if (kind === 'definition') {
    const [all, term, separator] = p.definition.exec(body)!
    marks.push({ from: start, to: start + term!.length, type: kind })
    marks.push({ from: start + all.length - separator!.length, to: start + all.length, type: 'symbol' })
  } else if (kind) {
    const marker = p[kind].exec(body)![0]
    marks.push({ from: start, to: start + marker.trimEnd().length, type: 'symbol' })
    const from = start + marker.length
    const answered = kind === 'question' ? p.definition.exec(plain.slice(from)) : null
    if (answered) {
      const to = from + answered[0].length
      marks.push({ from, to: from + answered[1]!.length, type: kind }, { from: to - answered[2]!.length, to, type: 'symbol' })
    } else marks.push({ from, to: end, type: kind })
  }
  // An unfinished marker covers the rest of its line, which says what is missing.
  const gap = p.unfinished?.exec(plain)
  if (gap) marks.push({ from: gap.index, to: end, type: 'gap' })
  for (const m of plain.matchAll(p.link)) marks.push({ from: m.index, to: m.index + m[0].length, type: 'link' })
  return marks.filter((m) => m.to > m.from).sort((a, b) => a.from - b.from || b.to - a.to)
}

/** The concept name inside a link such as [[active site]]. */
export const linkName = (link: string, markup: Markup) => link.slice(markup.linkOpen.length, -markup.linkClose.length)

/** Adds the marker, removes it if already there, or swaps the other one out. */
export function toggleMarker(line: string, kind: 'key' | 'question', markup: Markup): string {
  const [, lead = '', body = ''] = LEAD.exec(line) ?? []
  const current = classifyLine(line, markup)
  const marked = current === 'key' || current === 'question'
  const plain = marked ? body.replace(patterns(markup)[current], '') : body
  return current === kind ? lead + plain : `${lead}${markup[kind]} ${plain}`
}

/** 1-based line numbers inside code blocks, where markup has no meaning. */
export function fencedLines(text: string): Set<number> {
  const inside = new Set<number>()
  let fence: string | null = null
  text.split('\n').forEach((line, i) => {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence === null) {
      if (!mark) return
      fence = mark[1]!
      inside.add(i + 1)
      return
    }
    inside.add(i + 1)
    if (mark && mark[1]!.startsWith(fence) && !mark[2]!.trim()) fence = null
  })
  return inside
}
