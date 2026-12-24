import { type Block, partOf } from './blocks.ts'
import { plainName } from './concepts.ts'
import { isEmptyBullet, withoutLead } from './lines.ts'
import { classifyLine, type Markup, splitDefinition, splitQuestion } from './markup.ts'

export interface NoteText { name: string; text: string }

/** A line in one of a course's notes. */
export interface Place { note: string; line: number }

/** The answer may be on the same line, or below it. A follow-up question isn't an answer. */
export function isAnswered(lines: string[], block: Block, markup: Markup): boolean {
  if (splitQuestion(lines[block.line - 1]!, markup)?.answer) return true
  let within = '' // the follow-up question whose own answer is being skipped
  return block.parts.some((n) => {
    const line = lines[n - 1]!
    if (within && partOf(line, within)) return false
    within = classifyLine(line, markup) === 'question' ? line : ''
    return !within && bare(line, markup) !== '' && !isEmptyBullet(line)
  })
}

/** A line without its bullet and its key point or question marker. */
export function bare(line: string, markup: Markup): string {
  const body = withoutLead(line).trimEnd()
  const kind = classifyLine(line, markup)
  return kind === 'key' || kind === 'question' ? body.slice(markup[kind].length).trimStart() : body
}

/** A line as plain words, for showing outside its note. */
export function saying(line: string, markup: Markup): string {
  const pair = splitDefinition(line, markup)
  const asked = splitQuestion(line, markup)
  const text = pair ? `${pair.term}: ${pair.meaning}` : asked?.answer ? `${asked.question}: ${asked.answer}` : bare(line, markup)
  return plainName(text, markup)
}

/** Without capitals or accents, keeping every position. */
export const fold = (text: string) => text.normalize('NFC').replace(/[^\0-\x7f]|[A-Z]/gu, (c) => {
  const plain = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return plain.length === c.length ? plain : c
})
