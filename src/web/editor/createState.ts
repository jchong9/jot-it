import { autocompletion } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { deleteMarkupBackward, insertNewlineContinueMarkupCommand, markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { syntaxHighlighting } from '@codemirror/language'
import { search, searchKeymap } from '@codemirror/search'
import { EditorState, Prec } from '@codemirror/state'
import { drawSelection, EditorView, keymap, placeholder, tooltips } from '@codemirror/view'
import type { Markup } from '../../core/parse/markup.ts'
import { analysis, elsewhereFacet, elsewhereSlot, markupFacet, markupSlot } from './analysis.ts'
import { answerNext } from './answers.ts'
import { type Applied, appliedAt } from './applied.ts'
import { fromElsewhere } from './changes.ts'
import { leaveHeading } from './commands.ts'
import { highlighter, textStyle } from './highlight.ts'
import { type CardActions, linkPreview, suggestConcepts } from './links.ts'
import { tablePreviews } from './tables.ts'

interface Handlers extends CardActions {
  onEdit: (text: string) => void
  onLine: (line: number) => void
  /** The cursor moved or its line changed. */
  onApplied: (applied: Applied[]) => void
  onImages: (files: File[]) => void
  /** A table was tapped. */
  onTable: (at: number) => void
}

export function createState(text: string, markup: Markup, { onEdit, onLine, onApplied, onImages, onTable, ...card }: Handlers) {
  const takeImages = (data: DataTransfer | null, e: Event) => {
    const images = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'))
    if (!images.length) return false
    e.preventDefault()
    onImages(images)
    return true
  }
  return EditorState.create({
    doc: text,
    extensions: [
      Prec.highest(keymap.of([
        { key: 'Mod-s', run: () => true, preventDefault: true }, // saving is automatic
        { key: 'Enter', run: leaveHeading },
      ])),
      // Enter continues a list; on an empty bullet it ends the list.
      Prec.high(keymap.of([
        { key: 'Enter', run: answerNext },
        { key: 'Enter', run: insertNewlineContinueMarkupCommand({ nonTightLists: false }) },
        { key: 'Backspace', run: deleteMarkupBackward },
      ])),
      history(),
      drawSelection(),
      search({ top: true }),
      EditorState.phrases.of({
        next: 'Next', previous: 'Previous', all: 'Select all', 'match case': 'Match capitals', regexp: 'Pattern', 'by word': 'Whole words',
        replace: 'Replace', 'replace all': 'Replace all', Find: 'Find in this note', Replace: 'Replace with',
      }),
      // Without the shortcuts that turn lines into hidden HTML comments.
      keymap.of([...defaultKeymap.filter((k) => k.key !== 'Mod-/' && k.key !== 'Alt-A'), ...historyKeymap, ...searchKeymap, indentWithTab]),
      // Without underlined headings: an empty bullet below a line would turn it into one.
      markdown({ base: markdownLanguage, extensions: { remove: ['SetextHeading'] }, addKeymap: false, codeLanguages: languages }),
      syntaxHighlighting(textStyle),
      markupSlot.of(markupFacet.of(markup)),
      elsewhereSlot.of(elsewhereFacet.of([])),
      analysis,
      autocompletion({ override: [suggestConcepts], icons: false, activateOnTypingDelay: 0 }),
      linkPreview(card),
      tablePreviews((_, at) => onTable(at)),
      // Keep suggestions and cards clear of a phone's keyboard.
      tooltips({
        tooltipSpace: () => {
          const v = window.visualViewport
          return v
            ? { left: v.offsetLeft, top: v.offsetTop, right: v.offsetLeft + v.width, bottom: v.offsetTop + v.height }
            : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
        },
      }),
      highlighter,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Note', spellcheck: 'true', autocorrect: 'on', autocapitalize: 'sentences' }),
      placeholder('Start writing, or choose New lecture.'),
      EditorView.domEventHandlers({
        paste: (e) => takeImages(e.clipboardData, e),
        drop: (e) => takeImages(e.dataTransfer, e),
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged && !u.transactions.some((t) => t.annotation(fromElsewhere))) onEdit(u.state.doc.toString())
        if (u.docChanged || u.selectionSet) onLine(u.state.doc.lineAt(u.state.selection.main.head).number)
        if (u.docChanged || u.selectionSet || u.startState.facet(markupFacet) !== u.state.facet(markupFacet)) onApplied(appliedAt(u.state))
      }),
    ],
  })
}
