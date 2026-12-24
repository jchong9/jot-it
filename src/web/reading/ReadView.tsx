import 'katex/dist/katex.min.css'
import { memo, useMemo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { conceptKey, type PlacedConcept } from '../../core/parse/concepts.ts'
import type { Markup } from '../../core/parse/markup.ts'
import { forReading, readingBars } from '../../core/parse/reading.ts'
import { CODE_BLOCKS, codeBlockFor } from './codeBlocks.ts'
import { NoteImage } from './NoteImage.tsx'
import { noteMarkup } from './noteMarkup.ts'

interface Props {
  text: string
  /** Part of a note, shown somewhere else. */
  snippet?: boolean
  markup: Markup
  concepts: Map<string, PlacedConcept>
  onVisit: (concept: PlacedConcept) => void
  /** Loads an image stored with this course. */
  loadImage: (name: string) => Promise<Blob>
}

export default memo(function ReadView({ text, snippet = false, markup, concepts, onVisit, loadImage }: Props) {
  const ready = useMemo(() => forReading(text), [text])
  const components = useMemo<Components>(() => ({
    button: ({ node, children }) => {
      const concept = concepts.get(conceptKey(String(node?.properties.dataConcept ?? '')))
      return concept
        ? <button type="button" className="hl-link" title={concept.meaning} onClick={() => onVisit(concept)}>{children}</button>
        : <span className="hl-link undefined" title="Not defined yet">{children}</span>
    },
    a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
    img: ({ src, alt }) => {
      const name = /^images\/([^/]+)$/.exec(String(src ?? ''))?.[1]
      return name
        ? <NoteImage name={decodeURIComponent(name)} alt={alt ?? ''} load={loadImage} />
        : <a href={String(src)} target="_blank" rel="noreferrer">{alt || String(src)}</a>
    },
    table: ({ node: _, ...props }) => <div className="wide"><table {...props} /></div>,
    pre: ({ node, children }) => {
      const code = node?.children[0]
      const Block = code?.type === 'element' ? codeBlockFor(code.properties.className) : undefined
      const content = Block && code?.type === 'element' && code.children[0]?.type === 'text' ? code.children[0].value : null
      return Block && content !== null ? <Block source={content} /> : <pre tabIndex={0}>{children}</pre>
    },
  }), [concepts, onVisit, loadImage])

  const bars = useMemo(() => readingBars(text, markup), [text, markup])
  if (!text.trim()) return <p className="hint">Nothing to read yet. Choose Write to add to this note.</p>
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkMath, [noteMarkup, { markup, lines: text.split('\n'), source: ready.source, bars, snippet }]]}
      rehypePlugins={[[rehypeKatex, { strict: 'ignore' }], [rehypeHighlight, { plainText: Object.keys(CODE_BLOCKS) }]]}
      components={components}
    >
      {ready.text}
    </Markdown>
  )
})
