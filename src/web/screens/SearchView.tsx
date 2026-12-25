import { useDeferredValue, useMemo, useRef, useState } from 'react'
import type { Markup } from '../../core/parse/markup.ts'
import { correct, type CourseNotes, type Found, highlight, otherNames, searchNotes } from '../../core/study/search.ts'

const FIRST = 40
const LINES = 3

interface Props {
  /** Every course, starting with the open one; null while loading. */
  library: CourseNotes[] | null
  markup: Markup
  query: string
  onQuery: (query: string) => void
  onOpen: (course: string, found: Found) => void
  onClose: () => void
}

export function SearchView({ library, markup, query, onQuery, onOpen, onClose }: Props) {
  const page = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState<Set<string>>(new Set())
  const wanted = useDeferredValue(query)
  const named = useMemo(() => (library ?? []).map((c) => ({ ...c, names: otherNames(c.notes, markup) })), [library, markup])
  const results = useMemo(
    () => named.map(({ course, notes, names }) => ({ course, names, found: searchNotes(notes, wanted, markup, names) })).filter((r) => r.found.length),
    [named, wanted, markup],
  )
  const instead = useMemo(() => {
    if (results.length || !wanted.trim()) return null
    const better = correct(named.flatMap((c) => c.notes), wanted)
    return better && named.some((c) => searchNotes(c.notes, better, markup, c.names).length) ? better : null
  }, [results, named, wanted, markup])
  const total = results.reduce((n, r) => n + r.found.length, 0)

  return (
    <div className="page search" ref={page}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          page.current?.querySelector<HTMLElement>('.result')?.focus()
        }}
      >
        <input
          type="search" aria-label="Search all your notes" placeholder="Search all your notes" autoFocus onFocus={(e) => e.target.select()} autoComplete="off" enterKeyHint="search"
          value={query} onChange={(e) => { onQuery(e.target.value); setFull(new Set()) }}
          onKeyDown={(e) => { if (e.key === 'Escape' && !query) onClose() }} // with words in it, Escape clears them
        />
      </form>
      <p className="hint" role="status">
        {!wanted.trim() ? 'Finds words, parts of words and symbols in every course.'
          : !library ? 'Searching…'
            : total ? `${total} ${total === 1 ? 'result' : 'results'}`
              : `Nothing in your notes has ${wanted.trim().includes(' ') ? 'all of these words together. Try fewer words.' : `“${wanted.trim()}”.`}`}
      </p>
      {instead && (
        <p>Did you mean <button className="instead" onClick={() => { onQuery(instead); page.current?.querySelector('input')?.focus() }}>{instead}</button>?</p>
      )}
      {results.map(({ course, names, found }) => {
        const shown = full.has(course) ? found : found.slice(0, FIRST)
        const groups: { title: string; found: Found[] }[] = []
        for (const f of shown) {
          const title = f.term ? 'Definitions' : f.where
          if (groups.at(-1)?.title === title) groups.at(-1)!.found.push(f)
          else groups.push({ title, found: [f] })
        }
        return (
          <section key={course}>
            <h2>{course}</h2>
            {groups.map((group, i) => (
              <div key={i}>
                <h3>{group.title}</h3>
                <ul>
                  {group.found.map((f) => (
                    <li key={`${f.note} ${f.line}`}>
                      <button className={`result ${f.kind ? `is-${f.kind}` : ''}`} onClick={() => onOpen(course, f)}>
                        {f.lead && <span className="hint">{f.lead}</span>}
                        {f.lines.slice(0, LINES).map((line, n) => (
                          <span key={n}>{highlight(line, wanted, names).map((p, j) => (p.hit ? <mark key={j}>{p.text}</mark> : p.text))}</span>
                        ))}
                        {f.lines.length > LINES && <span className="hint">and {f.lines.length - LINES} more {f.lines.length - LINES === 1 ? 'line' : 'lines'}</span>}
                        {f.term && <span className="hint">{f.where}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {found.length > shown.length && (
              <button className="show-rest" onClick={() => setFull(new Set([...full, course]))}>Show {found.length - shown.length} more</button>
            )}
          </section>
        )
      })}
    </div>
  )
}
