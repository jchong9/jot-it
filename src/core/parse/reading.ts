import { parseBlocks } from './blocks.ts'
import { indentOf, isListItem } from './lines.ts'
import type { Markup } from './markup.ts'

/**
 * Prepares a note for a Markdown renderer. Notes treat each line as its own thought, while Markdown
 * joins neighbouring lines, so blank lines are added between them. `source` maps each new line back.
 */
export function forReading(text: string): { text: string; source: number[] } {
  const out: string[] = []
  const source: number[] = []
  let fence: string | null = null
  let math = false
  let previous = '' // the last line, or '' after a gap or a self-contained block
  let margin: string | null = null // indentation of the current list's first line

  text.split('\n').forEach((line, i) => {
    const add = (value: string) => { out.push(value); source.push(i + 1) }
    const gap = () => { if (out.length && out.at(-1) !== '') add('') }

    if (fence) {
      add(line)
      if (new RegExp(`^\\s*${fence}+\\s*$`).test(line)) { fence = null; previous = '' }
      return
    }
    if (math) {
      add(line)
      if (line.trim().endsWith('$$')) { math = false; previous = '' }
      return
    }
    const opening = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (opening) {
      gap()
      add(line)
      fence = opening[1]!
      return
    }
    if (/^\s*\$\$/.test(line)) {
      gap()
      const formula = line.trim()
      if (formula.length > 4 && formula.endsWith('$$')) {
        add('$$'); add(formula.slice(2, -2)); add('$$'); add('')
        previous = ''
      } else {
        add(line.trim())
        math = true
      }
      return
    }
    if (!line.trim()) {
      add('')
      previous = ''
      margin = null
      return
    }

    const inList = margin !== null && (isListItem(line) || indentOf(line).length > margin.length)
    if (!inList) margin = isListItem(line) ? indentOf(line) : null
    const table = line.includes('|') && previous.includes('|')
    const quote = /^\s*>/.test(line) && /^\s*>/.test(previous)
    if (!inList && !table && !quote) gap()
    // Outside a list, indentation only means "part of the line above", never a code block.
    add(margin !== null && inList ? line.slice(Math.min(margin.length, indentOf(line).length)) : line.trimStart())
    previous = line
  })
  return { text: out.join('\n'), source }
}

/** Groups of top-level lines that a colored bar joins, as [first, last] source lines. */
export function readingBars(text: string, markup: Markup) {
  const bars: { kind: string; from: number; to: number }[] = []
  for (const b of parseBlocks(text, markup)) {
    if (b.parts.length && b.line > (bars.at(-1)?.to ?? 0)) bars.push({ kind: b.kind, from: b.line, to: b.parts.at(-1)! })
  }
  return bars
}
