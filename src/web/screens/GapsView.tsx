import { type FormEvent, useMemo, useRef, useState } from 'react'
import { lectureName, parseLectures } from '../../core/parse/lectures.ts'
import type { NoteText } from '../../core/parse/text.ts'
import type { Gap, Rule } from '../../core/study/gaps.ts'

const REASON: Record<Rule, string> = {
  unfinished: 'Marked as unfinished',
  question: 'Question without an answer',
  meaning: 'Term without a definition',
  undefined: 'Linked, but never defined',
  empty: 'Heading with nothing under it',
  dangling: 'Seems to stop mid-thought',
  short: 'Very little under this heading',
  'missing-lecture': 'No notes for this lecture',
}

/** Gaps that can be filled right in the list, and what to ask for. */
const FILL: Partial<Record<Rule, { action: string; label: (gap: Gap) => string; save: string }>> = {
  question: { action: 'Answer', label: (g) => `Answer to “${g.text}”`, save: 'Save answer' },
  meaning: { action: 'Define', label: (g) => `What does “${g.text}” mean?`, save: 'Save definition' },
  undefined: { action: 'Define', label: (g) => `What does “${g.text}” mean?`, save: 'Save definition' },
}
const keyOf = (gap: Gap) => `${gap.id} ${gap.note} ${gap.line}`

interface Props {
  notes: NoteText[]
  gaps: Gap[]
  dismissed: Gap[]
  hints: boolean
  onHints: (on: boolean) => void
  /** Opens the gap in its note. */
  onFix: (gap: Gap) => void
  /** Writes an answer or definition into the note. */
  onFill: (gap: Gap, value: string) => Promise<void>
  /** The linked name is short for one already defined. */
  onShortName: (gap: Gap) => void
  /** Asks which concept it is another name for; missing when there are none. */
  onOtherName?: (gap: Gap) => void
  onDismiss: (gap: Gap) => void
  onRestore: (gap: Gap) => void
}

export function GapsView({ notes, gaps, dismissed, hints, onHints, onFix, onFill, onShortName, onOtherName, onDismiss, onRestore }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const [filling, setFilling] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const start = (gap: Gap) => { setFilling(keyOf(gap)); setValue(''); setError('') }
  const stop = () => { setFilling(null); list.current?.focus({ preventScroll: true }) }
  const save = (e: FormEvent, gap: Gap) => {
    e.preventDefault()
    onFill(gap, value).then(stop, (problem: Error) => setError(problem.message))
  }
  const groups = useMemo(() => {
    const lectures = new Map(notes.map((n) => [n.name, parseLectures(n.text)]))
    const out: { title: string; gaps: Gap[] }[] = []
    for (const gap of gaps) {
      const lecture = gap.rule === 'missing-lecture' ? null : lectures.get(gap.note)?.findLast((l) => l.line <= gap.line)
      const title = gap.rule === 'missing-lecture' ? 'Missing lectures'
        : lecture ? lectureName(lecture) : gap.note
      if (out.at(-1)?.title === title) out.at(-1)!.gaps.push(gap)
      else out.push({ title, gaps: [gap] })
    }
    return out
  }, [notes, gaps])

  return (
    <div className="page gaps" ref={list} tabIndex={-1}>
      {!gaps.length && (
        <p className="all-clear">No gaps found in this course. The app can only spot thoughts that look unfinished, so it’s still worth reading through.</p>
      )}
      {groups.map((group, i) => (
        <section key={i}>
          <h2>{group.title}</h2>
          <ul>
            {group.gaps.map((gap) => (
              <li key={keyOf(gap)}>
                <div className="what">
                  <button className="open-gap" title="Open in the note" onClick={() => onFix(gap)}>{gap.text}</button>
                  <p className="hint">{REASON[gap.rule]}</p>
                </div>
                {filling === keyOf(gap) ? (
                  <form onSubmit={(e) => save(e, gap)}>
                    <label>
                      {FILL[gap.rule]!.label(gap)}
                      <textarea autoFocus rows={3} value={value} onChange={(e) => { setValue(e.target.value); setError('') }} />
                    </label>
                    {error && <p className="problem" role="alert">{error}</p>}
                    <div>
                      <button className="primary">{FILL[gap.rule]!.save}</button>
                      <button type="button" onClick={stop}>Cancel</button>
                    </div>
                  </form>
                ) : <>
                <button
                  className="fix" aria-label={`${FILL[gap.rule]?.action ?? 'Fix'}: ${gap.text}`}
                  onClick={() => (FILL[gap.rule] ? start(gap) : onFix(gap))}
                >
                  {FILL[gap.rule]?.action ?? 'Fix'}
                </button>
                {gap.long && <button onClick={() => { onShortName(gap); list.current?.focus({ preventScroll: true }) }}>It’s short for {gap.long.name}</button>}
                {gap.concept && !gap.long && onOtherName && <button aria-label={`Another name for…: ${gap.text}`} onClick={() => onOtherName(gap)}>Another name for…</button>}
                <button
                  aria-label={`Dismiss: ${gap.text}`}
                  onClick={() => { onDismiss(gap); list.current?.focus({ preventScroll: true }) }}
                >
                  Dismiss
                </button>
                </>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <label className="check">
        <input type="checkbox" checked={hints} onChange={(e) => onHints(e.target.checked)} />
        Also show possible gaps, such as very short sections and missing lectures
      </label>
      {dismissed.length > 0 && (
        <details>
          <summary>{dismissed.length} dismissed</summary>
          <ul>
            {dismissed.map((gap) => (
              <li key={`${gap.id} ${gap.note} ${gap.line}`}>
                <div className="what"><p>{gap.text}</p><p className="hint">{REASON[gap.rule]}</p></div>
                <button aria-label={`Restore: ${gap.text}`} onClick={() => onRestore(gap)}>Restore</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
