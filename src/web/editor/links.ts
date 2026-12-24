import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { EditorState, StateEffect, StateField } from '@codemirror/state'
import { closeHoverTooltips, EditorView, hoverTooltip, showTooltip, type Tooltip } from '@codemirror/view'
import { conceptKey, longFor, type PlacedConcept, splitName } from '../../core/parse/concepts.ts'
import { linkName, markLine } from '../../core/parse/markup.ts'
import { analysis, markupFacet } from './analysis.ts'
import { defineBelow } from './commands.ts'

/** Suggests the course's concepts inside a link. */
export function suggestConcepts(context: CompletionContext): CompletionResult | null {
  const { state, pos } = context
  const { linkOpen, linkClose, definition } = state.facet(markupFacet)
  const line = state.doc.lineAt(pos)
  const before = line.text.slice(0, pos - line.from)
  const start = before.lastIndexOf(linkOpen)
  if (start < 0) return null
  const typed = before.slice(start + linkOpen.length)
  if (typed.includes(linkClose)) return null
  const from = line.from + start + linkOpen.length

  const finish = (name: string) => (view: EditorView, _: Completion, a: number, b: number) => {
    const closed = view.state.sliceDoc(b, b + linkClose.length) === linkClose
    view.dispatch({
      changes: { from: a, to: b, insert: closed ? name : name + linkClose },
      selection: { anchor: a + name.length + linkClose.length },
    })
  }
  const query = typed.trim().toLowerCase()
  /** The name you started typing is written; otherwise the long one, without the brackets. */
  const written = ({ name }: PlacedConcept) => {
    const { long, others } = splitName(name)
    return [long, ...others].find((n) => query && n.toLowerCase().startsWith(query)) ?? long
  }
  const starts = (c: PlacedConcept) => Number(written(c).toLowerCase().startsWith(query))
  const matches = [...new Set(state.field(analysis).concepts.values())]
    .filter((c) => c.name.toLowerCase().includes(query))
    .sort((a, b) => starts(b) - starts(a) || a.name.localeCompare(b.name))
  const options: Completion[] = matches.map((c) => ({
    label: c.name, detail: c.meaning.split('\n')[0]!.slice(0, 60), apply: finish(written(c)),
  }))
  if (query && !state.field(analysis).concepts.has(conceptKey(typed.trim()))) {
    options.push({ label: typed.trim(), detail: 'Not defined yet', apply: finish(typed.trim()) })
  } else if (!options.length) {
    options.push({ label: 'No concepts yet', detail: `Write “Term ${definition} meaning” to make one`, apply: () => {} })
  }
  return { from, options, filter: false }
}

export interface CardActions {
  onVisit: (concept: PlacedConcept) => void
  /** `short` is another name for this concept. */
  onShortName: (concept: PlacedConcept, short: string) => void
  /** Asks which concept this is another name for. */
  onOtherName: (name: string) => void
}

/** What a linked concept means and where it is defined. */
function conceptCard(state: EditorState, pos: number, { onVisit, onShortName, onOtherName }: CardActions): Tooltip | null {
  const line = state.doc.lineAt(pos)
  const { fenced, concepts } = state.field(analysis)
  if (fenced.has(line.number)) return null
  const markup = state.facet(markupFacet)
  const link = markLine(line.text, markup).find((m) =>
    m.type === 'link' && line.from + m.from <= pos && pos <= line.from + m.to)
  if (!link) return null
  const name = linkName(line.text.slice(link.from, link.to), markup).trim()
  return {
    pos: line.from + link.from, end: line.from + link.to, above: true,
    create: (view) => {
      const concept = concepts.get(conceptKey(name))
      const dom = document.createElement('div')
      dom.className = 'concept-card'
      const add = (tag: string, text: string) => dom.appendChild(Object.assign(document.createElement(tag), { textContent: text }))
      add('strong', concept?.name ?? name)
      if (concept) {
        add('p', concept.meaning || 'No meaning written yet.')
        add('button', concept.note ? `Go to definition in ${concept.note}` : 'Go to definition').onclick = () => onVisit(concept)
      } else {
        add('p', 'Not defined yet.')
        const long = longFor(name, new Set(concepts.values()))
        if (long) {
          add('button', `It’s short for ${long.name}`).onclick = () => {
            view.dispatch({ effects: [closeHoverTooltips, showCard.of(null)] })
            onShortName(long, name)
          }
        }
        if (concepts.size) {
          add('button', 'It’s another name for…').onclick = () => {
            view.dispatch({ effects: [closeHoverTooltips, showCard.of(null)] })
            onOtherName(name)
          }
        }
        // The tapped card belongs to the view that shows it.
        add('button', 'Define it').onclick = () => defineBelow(view, line.number, name)
      }
      return { dom }
    },
  }
}

export const showCard = StateEffect.define<Tooltip | null>()
const tappedCard = StateField.define<Tooltip | null>({
  create: () => null,
  update(card, tr) {
    for (const e of tr.effects) if (e.is(showCard)) return e.value
    return tr.docChanged ? null : card
  },
  provide: (field) => showTooltip.from(field),
})

/** The card opens on hover, or on tap where there is no mouse. */
export const linkPreview = (actions: CardActions) => [
  hoverTooltip((view, pos) => matchMedia('(hover: hover)').matches ? conceptCard(view.state, pos, actions) : null),
  tappedCard,
  EditorView.domEventHandlers({
    click(event, view) {
      if (matchMedia('(hover: hover)').matches) return
      const onLink = (event.target as Element).closest('.hl-link')
      const pos = onLink ? view.posAtCoords({ x: event.clientX, y: event.clientY }) : null
      const card = pos === null ? null : conceptCard(view.state, pos, actions)
      if (card || view.state.field(tappedCard)) view.dispatch({ effects: showCard.of(card) })
    },
  }),
]
