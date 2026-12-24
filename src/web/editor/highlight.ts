import { HighlightStyle } from '@codemirror/language'
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import type { Block } from '../../core/parse/blocks.ts'
import { conceptKey } from '../../core/parse/concepts.ts'
import { classifyLine, linkName, markLine } from '../../core/parse/markup.ts'
import { bare } from '../../core/parse/text.ts'
import { analysis, markupFacet } from './analysis.ts'
import { isEmptyAnswer, startAnswer } from './answers.ts'

const mark = (name: string) => Decoration.mark({ class: `hl-${name}` })
const marks = {
  key: mark('key'), question: mark('question'), definition: mark('definition'),
  link: mark('link'), gap: mark('gap'), symbol: mark('symbol'), date: mark('date'), undefinedLink: mark('link undefined'),
}
const bar = (kind: Block['kind']) => Decoration.line({ class: `block block-${kind}` })
const codeLine = Decoration.line({ class: 'code-line', attributes: { spellcheck: 'false' } })
const barStyles = { key: bar('key'), question: bar('question'), definition: bar('definition'), gap: bar('gap') }

/** Faint text that says what goes on an empty line. It is not part of the note. */
class Ghost extends WidgetType {
  text: string
  constructor(text: string) { super(); this.text = text }
  eq(other: Ghost) { return other.text === this.text }
  toDOM() {
    return Object.assign(document.createElement('span'), { className: 'cm-placeholder ghost', textContent: this.text, ariaHidden: 'true' })
  }
}

class AddAnswer extends WidgetType {
  eq() { return true }
  toDOM(view: EditorView) {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'add-answer', textContent: 'Add answer' })
    button.onmousedown = (e) => e.preventDefault() // keeps a phone's keyboard in place
    button.onclick = () => startAnswer(view, view.state.doc.lineAt(view.posAtDOM(button)).number)
    return button
  }
  ignoreEvent() { return true }
}

const hint = (widget: WidgetType) => Decoration.widget({ widget, side: 1 })
const ghosts = {
  key: hint(new Ghost('What should you remember?')),
  question: hint(new Ghost('What do you want to ask?')),
  answer: hint(new Ghost('Write the answer, or press Enter to leave it open')),
}
const addAnswer = hint(new AddAnswer())

function highlight(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const { fenced, bars, concepts, open } = view.state.field(analysis)
  const markup = view.state.facet(markupFacet)
  const { doc } = view.state
  const current = doc.lineAt(view.state.selection.main.head).number
  let done = 0
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const line = view.state.doc.lineAt(pos)
      pos = line.to + 1
      if (line.number <= done) continue
      done = line.number
      if (fenced.has(line.number)) {
        builder.add(line.from, line.from, codeLine)
        continue
      }
      const kind = bars.get(line.number)
      if (kind) builder.add(line.from, line.from, barStyles[kind])
      const found = markLine(line.text, markup).map((m) => {
        const missing = m.type === 'link' && !concepts.has(conceptKey(linkName(line.text.slice(m.from, m.to), markup)))
        return [m.from, m.to, missing ? marks.undefinedLink : marks[m.type]] as const
      })
      const date = /^# .*?(\(\d{4}-\d{2}-\d{2}\))\s*$/.exec(line.text)?.[1]
      if (date) {
        const start = line.text.lastIndexOf(date)
        found.push([start, start + date.length, marks.date])
        found.sort((a, b) => a[0] - b[0] || b[1] - a[1])
      }
      for (const [start, end, style] of found) builder.add(line.from + start, line.from + end, style)

      const type = classifyLine(line.text, markup)
      const above = line.number > 1 ? doc.line(line.number - 1) : null
      if ((type === 'key' || type === 'question') && !bare(line.text, markup)) builder.add(line.to, line.to, ghosts[type])
      else if (above && open.has(line.number - 1) && isEmptyAnswer(line.text, above.text)) builder.add(line.to, line.to, ghosts.answer)
      else if (open.has(line.number) && line.number !== current) {
        const below = line.number < doc.lines ? doc.line(line.number + 1).text : null
        if (below === null || !isEmptyAnswer(below, line.text)) builder.add(line.to, line.to, addAnswer)
      }
    }
  }
  return builder.finish()
}

export const highlighter = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(view: EditorView) { this.decorations = highlight(view) }
  update(u: ViewUpdate) {
    const changed = u.startState.field(analysis, false) !== u.state.field(analysis)
    if (changed || u.viewportChanged || u.selectionSet) this.decorations = highlight(u.view)
  }
}, { decorations: (v) => v.decorations })

export const textStyle = HighlightStyle.define([
  { tag: tags.heading1, class: 'md-h1' },
  { tag: tags.heading2, class: 'md-h2' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], class: 'md-h3' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, class: 'md-code' },
  { tag: tags.processingInstruction, class: 'md-symbol' },
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], class: 'code-keyword' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], class: 'code-string' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], class: 'code-number' },
  { tag: tags.comment, class: 'code-comment' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName), tags.typeName, tags.className], class: 'code-name' },
])
