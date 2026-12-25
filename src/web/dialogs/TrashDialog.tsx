import { useRef, useState } from 'react'
import type { Deleted, Place, Trash } from '../data/api.ts'
import { useModal } from './useModal.ts'

interface Props {
  trash: Trash
  /** Whether other devices keep copies too. */
  synced: boolean
  onRestore: (item: string) => Promise<Place>
  onDelete: (items: string[]) => Promise<void>
  /** Looks again at what is there. */
  onReload: () => Promise<void>
  onClose: () => void
}

const ALL = Symbol('all')
/** The question can be longer than the buttons it replaces. */
const reveal = (question: HTMLElement | null) => question?.scrollIntoView({ block: 'nearest' })
const nameOf = ({ course, note }: Place) => note ?? course

function dateOf(time: number) {
  const date = new Date(time)
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year })
}

/** What was deleted, to bring back or to delete for good. */
export function TrashDialog({ trash: { deleted, others }, synced, onRestore, onDelete, onReload, onClose }: Props) {
  const ref = useModal()
  const title = useRef<HTMLHeadingElement>(null)
  /** What is about to be deleted for good, once confirmed. */
  const [asking, setAsking] = useState<string | typeof ALL | null>(null)
  /** Pressing twice does nothing. Not shown, as it is over in a moment and would only flicker. */
  const busy = useRef(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')

  async function run(action: () => Promise<string>) {
    if (busy.current) return
    busy.current = true
    let [message, problem] = ['', '']
    const failed = (e: Error) => { problem = e.message }
    await action().then((text) => { message = text }, failed)
    await onReload().catch(failed)
    // All at once, so the message and the list change together.
    setDone(message)
    setError(problem)
    if (!problem) setAsking(null)
    busy.current = false
    title.current?.focus() // the button that was pressed is gone
  }
  const restore = (it: Deleted) => run(async () => {
    const back = await onRestore(it.item)
    return back.note === null ? `Restored ${back.course}.` : `Restored “${back.note}” to ${back.course}.`
  })
  const remove = (items: string[], what: string) => run(async () => {
    await onDelete(items)
    return `Permanently deleted ${what}.`
  })
  const cancel = <button autoFocus onClick={() => { setAsking(null); title.current?.focus() }}>Cancel</button>

  const everything = [...deleted.map((d) => d.item), ...others]
  return (
    <dialog ref={ref} className="trash" onClose={onClose} aria-labelledby="trash-title">
      <h2 id="trash-title" ref={title} tabIndex={-1}>Deleted notes</h2>
      {deleted.length === 0 && !done && <p>{everything.length ? 'No deleted notes, only leftovers such as pictures.' : 'Notes and courses you delete will wait here, in case you want them back.'}</p>}
      {deleted.length > 0 && (
        <ul>
          {deleted.map((it) => (
            <li key={it.item}>
              <div>
                <strong>{nameOf(it)}</strong>
                <p className="hint">{it.note === null ? 'Whole course' : `From ${it.course}`}, deleted {dateOf(it.at)}</p>
                <p className="about">{it.about || 'Empty note'}</p>
              </div>
              {asking === it.item ? (
                <div className="choice" ref={reveal} role="group" aria-label={`Permanently delete ${nameOf(it)}?`}>
                  <p>This can’t be undone.</p>
                  {cancel}
                  <button className="danger" onClick={() => void remove([it.item], `“${nameOf(it)}”`)}>Delete permanently</button>
                </div>
              ) : (
                <div className="choice">
                  <button className="change" aria-label={`Restore ${nameOf(it)}`} onClick={() => void restore(it)}>Restore</button>
                  <button aria-label={`Delete ${nameOf(it)} permanently`} onClick={() => setAsking(it.item)}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="done" role="status">{done}</p>
      {error && <p className="problem" role="alert">{error}</p>}
      {synced && everything.length > 0 && (
        <p className="hint">Deleting permanently clears this device only. Your other devices and your GitHub repository’s history may still have copies.</p>
      )}
      {asking === ALL ? (
        <div className="dialog-actions" role="group" aria-label="Permanently delete everything here?">
          <p>Delete everything here? This can’t be undone.</p>
          {cancel}
          <button className="danger" onClick={() => void remove(everything, 'everything')}>Delete all permanently</button>
        </div>
      ) : (
        <div className="dialog-actions">
          {everything.length > 0 && <button className="reset" onClick={() => setAsking(ALL)}>Delete all</button>}
          <button className="primary" onClick={() => ref.current?.close()}>Done</button>
        </div>
      )}
    </dialog>
  )
}
