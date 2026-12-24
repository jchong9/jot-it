import { indentOf, isListItem } from './lines.ts'
import { classifyLine, fencedLines, isUnfinished, type LineKind, type Markup } from './markup.ts'

/** A marked line together with the bullets and indented lines below it. */
export interface Block {
  kind: LineKind | 'gap'
  /** 1-based */
  line: number
  parts: number[]
}

const indent = (line: string) => indentOf(line).replaceAll('\t', '    ').length

/** Whether a line continues the one above it: nested deeper, or a bullet under a sentence. */
export function partOf(line: string, owner: string): boolean {
  if (!line.trim()) return false
  if (indent(line) > indent(owner)) return true
  return isListItem(line) && !isListItem(owner) && indent(line) === indent(owner)
}

export function parseBlocks(text: string, markup: Markup, fenced = fencedLines(text)): Block[] {
  const lines = text.split('\n')
  const blocks: Block[] = []
  let open: Block[] = []
  lines.forEach((line, i) => {
    const number = i + 1
    if (!line.trim() || fenced.has(number)) {
      open = []
      return
    }
    while (open.length && !partOf(line, lines[open.at(-1)!.line - 1]!)) open.pop()
    for (const block of open) block.parts.push(number)
    const kind = classifyLine(line, markup) ?? (isUnfinished(line, markup) ? 'gap' : null)
    if (kind) {
      const block: Block = { kind, line: number, parts: [] }
      blocks.push(block)
      open.push(block)
    }
  })
  return blocks
}
