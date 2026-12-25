import type { EditorState } from '@codemirror/state'
import { classifyLine, isUnfinished, type LineKind, markLine } from '../../core/parse/markup.ts'
import { analysis, markupFacet } from './analysis.ts'

export type Applied = LineKind | 'link' | 'heading' | 'unfinished'

/** The link the cursor is in, or right beside: tapping one can land at its edge. */
export function linkAt(state: EditorState) {
  const { main } = state.selection
  const line = state.doc.lineAt(main.head)
  if (state.field(analysis).fenced.has(line.number)) return null
  const found = markLine(line.text, state.facet(markupFacet))
    .find((m) => m.type === 'link' && line.from + m.from <= main.head && main.head <= line.from + m.to)
  return found ? { from: line.from + found.from, to: line.from + found.to } : null
}

/** What the tools have already done where the cursor is. */
export function appliedAt(state: EditorState): Applied[] {
  const line = state.doc.lineAt(state.selection.main.head)
  if (state.field(analysis).fenced.has(line.number)) return []
  const markup = state.facet(markupFacet)
  const kind = classifyLine(line.text, markup)
  return [
    ...(kind ? [kind] : []),
    ...(linkAt(state) ? ['link' as const] : []),
    ...(/^#{1,6}\s/.test(line.text) ? ['heading' as const] : []),
    ...(isUnfinished(line.text, markup) ? ['unfinished' as const] : []),
  ]
}
