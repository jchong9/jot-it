import type { Root, RootContent } from 'mdast'
import { visit } from 'unist-util-visit'
import { HEADING_DATE } from '../../core/parse/lines.ts'
import { classifyLine, linkName, literal, type Markup, markLine } from '../../core/parse/markup.ts'
import type { readingBars } from '../../core/parse/reading.ts'

/** Loose on purpose: this builds custom nodes that the standard Markdown types don't include. */
interface Node { type: string; value?: string; children?: Node[]; data?: Record<string, unknown>; position?: { start: { line: number } } }

const span = (className: string, children: Node[]): Node =>
  ({ type: 'noteSpan', data: { hName: 'span', hProperties: { className } }, children })
const plain = (value: string): Node => ({ type: 'text', value })

/** Applies the notes' own markup to a parsed document. */
export function noteMarkup(options: { markup: Markup; lines: string[]; source: number[]; bars: ReturnType<typeof readingBars>; snippet: boolean }) {
  const { markup, lines, source, bars, snippet } = options
  const lineOf = (node: Node) => source[(node.position?.start.line ?? 1) - 1] ?? 1

  const links = (node: Node): Node[] => {
    if (node.type !== 'text') {
      if (node.children && node.type !== 'link') node.children = node.children.flatMap(links)
      return [node]
    }
    const out: Node[] = []
    let at = 0
    for (const m of markLine(node.value!, markup).filter((m) => m.type === 'link')) {
      const name = linkName(node.value!.slice(m.from, m.to), markup)
      out.push(plain(node.value!.slice(at, m.from)), {
        type: 'noteLink', data: { hName: 'button', hProperties: { dataConcept: name.trim() } }, children: [plain(name)],
      })
      at = m.to
    }
    return [...out, plain(node.value!.slice(at))].filter((n) => n.type !== 'text' || n.value)
  }

  /** Splits children where `find` first matches inside plain text. */
  const split = (children: Node[], find: (text: string) => [number, number] | null) => {
    for (const [i, child] of children.entries()) {
      const at = child.type === 'text' ? find(child.value!) : null
      if (!at) continue
      const text = child.value!
      return {
        before: [...children.slice(0, i), plain(text.slice(0, at[0]))],
        after: [plain(text.slice(at[1])), ...children.slice(i + 1)],
      }
    }
    return null
  }

  const separator = new RegExp(`\\s${literal(markup.definition)}(?=\\s|$)`, markup.ignoreCase ? 'iu' : 'u')
  const atDefinition = (nodes: Node[]) => split(nodes, (text) => {
    const found = separator.exec(text)
    return found && [found.index, found.index + found[0].length]
  })

  /** Colors an unfinished thought, from its marker to the end. */
  const markGap = (children: Node[]) => {
    const gap = split(children, (text) => {
      const found = markLine(text, markup).find((m) => m.type === 'gap')
      return found ? [found.from, found.from] : null
    })
    return gap ? [...gap.before, span('hl-gap', gap.after)] : children
  }

  return (tree: Root) => {
    if (!snippet) {
      visit(tree as never, ['table', 'code'], (raw: Node) => {
        raw.data = { ...raw.data, hProperties: { ...(raw.data?.hProperties as object), id: `line-${lineOf(raw)}` } }
      })
    }
    visit(tree as never, ['paragraph', 'heading'], (raw: Node, _: number, parent: Node) => {
      const line = lineOf(raw)
      if (snippet) { /* only whole notes can be jumped into */ }
      else if (parent.type !== 'listItem') raw.data = { ...raw.data, hProperties: { id: `line-${line}` } }
      else parent.data = { ...parent.data, hProperties: { id: `line-${lineOf(parent)}` } }
      let children = markGap(raw.children!.flatMap(links))

      const kind = raw.type === 'paragraph' ? classifyLine(lines[line - 1] ?? '', markup) : null
      if (kind === 'definition') {
        const parts = atDefinition(children)
        if (parts) children = [span('hl-definition', parts.before), ...parts.after]
      } else if (kind) {
        const first = children[0]
        const marker = markup[kind]
        if (first?.type === 'text' && first.value!.slice(0, marker.length).toLowerCase() === marker.toLowerCase()) {
          const body = [plain(first.value!.slice(marker.length).trimStart()), ...children.slice(1)]
          const parts = kind === 'question' ? atDefinition(body) : null
          children = parts ? [span('hl-question', parts.before), { type: 'break' }, ...parts.after] : [span(`hl-${kind}`, body)]
        }
      }
      const last = children.at(-1)
      const date = raw.type === 'heading' && last?.type === 'text' ? HEADING_DATE.exec(last.value!) : null
      if (date) children = [...children.slice(0, -1), plain(last!.value!.slice(0, date.index)), span('hl-date', [plain(date[0])])]
      raw.children = children
    })

    // Links and unfinished marks work inside tables too.
    visit(tree as never, 'tableCell', (cell: Node) => {
      cell.children = markGap(cell.children!.flatMap(links))
      // A bar is written \\| in a table, but in a formula that would draw a double bar.
      visit(cell as never, 'inlineMath', (math: Node) => {
        math.value = math.value!.replaceAll('\\|', '|')
        math.data = { ...math.data, hChildren: [plain(math.value)] }
      })
    })

    const grouped: Node[] = []
    for (const node of tree.children as Node[]) {
      const line = lineOf(node)
      const bar = bars.find((b) => b.from <= line && line <= b.to)
      const last = grouped.at(-1)
      if (!bar) grouped.push(node)
      else if (last?.data?.bar === bar) last.children!.push(node)
      else grouped.push({ type: 'noteBlock', data: { bar, hName: 'div', hProperties: { className: `block block-${bar.kind}` } }, children: [node] })
    }
    tree.children = grouped as RootContent[]
  }
}
