import { conceptKey, isShortFor, plainName, splitName } from '../parse/concepts.ts'
import { indentOf, leadOf, withoutLead } from '../parse/lines.ts'
import { type Markup, splitDefinition, splitQuestion, toggleMarker } from '../parse/markup.ts'
import { parseUnits } from '../parse/units.ts'
import { findGaps, type Gap } from '../study/gaps.ts'

/** What an answer below this question starts with: a bullet that belongs to it. */
export function answerStart(question: string): string {
  const indent = indentOf(question)
  return `${indent}${' '.repeat(leadOf(question).length - indent.length)}- `
}

const typedLines = (value: string) =>
  value.split('\n').map((l) => withoutLead(l.trim())).filter(Boolean)

/** Where a new definition goes: after the whole thought that `number` is in. */
export function definitionSpot(text: string, number: number): { at: number; tight: boolean } {
  const { lead, units } = parseUnits(text)
  let last = lead
  let tight = false
  for (const [i, unit] of units.entries()) {
    const end = last + unit.lines.length
    if (number <= end) {
      last = end
      tight = !unit.gap && i + 1 < units.length
      break
    }
    last = end + unit.gap
  }
  return { at: text.split('\n').slice(0, last).join('\n').length, tight }
}

/** Writes an answer or a definition into the note a gap was found in. */
export function fillGap(text: string, gap: Gap, value: string, markup: Markup): string {
  const typed = typedLines(value)
  if (!typed.length) throw new Error('Write something first.')
  // The note may have changed since the list was drawn.
  const same = findGaps([{ name: gap.note, text }], markup).filter((g) => g.id === gap.id)
  const now = same.find((g) => g.line === gap.line) ?? same[0]
  if (!now) throw new Error('This part of the note has changed. Open it to make your edit there.')

  const lines = text.split('\n')
  const line = lines[now.line - 1]!
  if (gap.rule === 'question') {
    const start = answerStart(line)
    const unused = lines[now.line]?.trimEnd() === start.trimEnd() ? 1 : 0
    // A marker typed without an answer after it is no longer needed.
    const open = splitQuestion(line, markup)?.answer === '' ? line.trimEnd().slice(0, -markup.definition.length).trimEnd() : line
    return lines.toSpliced(now.line - 1, 1 + unused, open, ...typed.map((t) => start + t)).join('\n')
  }
  const [first, ...rest] = typed
  if (gap.rule === 'meaning') {
    return lines.toSpliced(now.line - 1, 1, `${line.trimEnd()} ${first}`, ...rest.map((t) => answerStart(line) + t)).join('\n')
  }
  if (gap.rule === 'undefined') {
    const { at, tight } = definitionSpot(text, now.line)
    const definition = [`${gap.concept} ${markup.definition} ${first}`, ...rest.map((t) => `- ${t}`)].join('\n')
    return `${text.slice(0, at)}\n\n${definition}${tight ? '\n' : ''}${text.slice(at)}`
  }
  throw new Error('Open the note to fix this one.')
}

/** Adds another name to a definition: "Binary search tree ::" becomes "Binary search tree (BST) ::", or "(aka sorted tree)". */
export function addName(text: string, number: number, name: string, other: string, markup: Markup): string {
  const lines = text.split('\n')
  const line = lines[number - 1] ?? ''
  const term = splitDefinition(line, markup)?.term
  if (term === undefined || plainName(term, markup) !== name) throw new Error('This definition has changed. Open the note to add the name there.')
  const added = other.trim()
  if (!added) throw new Error('Enter a name.')
  const { long, others } = splitName(name)
  const aka = /\baka\b|a\.k\.a\.|also (?:called|known as)/i.test(term) ? '' : 'aka '
  const close = term.lastIndexOf(')')
  const next = others.length ? `${term.slice(0, close)}, ${aka}${added}${term.slice(close)}`
    : `${term} (${isShortFor(added, long) ? '' : 'aka '}${added})`
  const start = line.indexOf(term)
  const changed = line.slice(0, start) + next + line.slice(start + term.length)
  const result = splitDefinition(changed, markup)
  if (!result || !splitName(plainName(result.term, markup)).others.some((o) => conceptKey(o) === conceptKey(added))) {
    throw new Error('Use a name without commas, brackets or markup.')
  }
  return lines.with(number - 1, changed).join('\n')
}

/** Marks a line as a key point, if it is still the line that was shown. */
export function makeKeyPoint(text: string, number: number, shown: string, markup: Markup): string {
  const lines = text.split('\n')
  if (lines[number - 1] !== shown) throw new Error('This part of the note has changed. Open it to mark it there.')
  return lines.with(number - 1, toggleMarker(shown, 'key', markup)).join('\n')
}
