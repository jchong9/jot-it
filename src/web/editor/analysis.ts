import { Compartment, EditorState, Facet, StateField, Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { type Block, parseBlocks } from '../../core/parse/blocks.ts'
import { conceptKey, findConcepts, keysFor, type PlacedConcept, splitName } from '../../core/parse/concepts.ts'
import { DEFAULT_MARKUP, fencedLines, type Markup } from '../../core/parse/markup.ts'
import { isAnswered } from '../../core/parse/text.ts'

export const markupFacet = Facet.define<Markup, Markup>({ combine: (values) => values[0] ?? DEFAULT_MARKUP })
export const markupSlot = new Compartment()

export function setMarkup(view: EditorView, markup: Markup) {
  view.dispatch({ effects: markupSlot.reconfigure(markupFacet.of(markup)) })
}

export const elsewhereFacet = Facet.define<PlacedConcept[], PlacedConcept[]>({ combine: (values) => values[0] ?? [] })
export const elsewhereSlot = new Compartment()

/** Concepts from the course's other notes, which links here can also use. */
export function setElsewhere(view: EditorView, concepts: PlacedConcept[]) {
  view.dispatch({ effects: elsewhereSlot.reconfigure(elsewhereFacet.of(concepts)) })
}

interface Analysis {
  fenced: Set<number>
  /** The innermost block each line belongs to, for multi-part notes. */
  bars: Map<number, Block['kind']>
  /** By every name a concept has. */
  concepts: Map<string, PlacedConcept>
  /** Lines with a question that has no answer yet. */
  open: Set<number>
}

function analyse(state: EditorState): Analysis {
  const text = state.doc.toString()
  const markup = state.facet(markupFacet)
  const fenced = fencedLines(text)
  const blocks = parseBlocks(text, markup, fenced)
  const bars: Analysis['bars'] = new Map()
  for (const b of blocks) if (b.parts.length) for (const n of [b.line, ...b.parts]) bars.set(n, b.kind)
  const concepts: Analysis['concepts'] = new Map()
  const here = findConcepts(text, markup, blocks).map((c) => ({ ...c, note: null }))
  const all = [...here, ...state.facet(elsewhereFacet)]
  const keyOf = keysFor(all)
  for (const c of all) if (!concepts.has(keyOf(c.name))) concepts.set(keyOf(c.name), c)
  // Links can use any of its names.
  for (const c of all) for (const other of splitName(c.name).others) concepts.set(conceptKey(other), concepts.get(keyOf(other))!)
  const lines = text.split('\n')
  const open = new Set(blocks.filter((b) => b.kind === 'question' && !isAnswered(lines, b, markup)).map((b) => b.line))
  return { fenced, bars, concepts, open }
}

export const analysis = StateField.define<Analysis>({
  create: analyse,
  update: (value, tr: Transaction) =>
    tr.docChanged || tr.startState.facet(markupFacet) !== tr.state.facet(markupFacet) ||
    tr.startState.facet(elsewhereFacet) !== tr.state.facet(elsewhereFacet) ? analyse(tr.state) : value,
})

export const conceptsIn = (view: EditorView) => view.state.field(analysis).concepts
