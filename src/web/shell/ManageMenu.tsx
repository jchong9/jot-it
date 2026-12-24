import { type MouseEvent, useEffect } from 'react'
import type { Open } from '../state/lastPlace.ts'
import type { Requests } from '../state/useRequests.ts'

interface Props { open: Open; /** The open note is what is showing */ withNote: boolean; requests: Requests }

/** Renames or deletes what is open. */
export function ManageMenu({ open, withNote, requests }: Props) {
  // It closes when you go elsewhere, like any other menu.
  useEffect(() => {
    const close = (e: Event) => {
      const menu = document.querySelector<HTMLDetailsElement>('.menu[open]')
      if (!menu || (e instanceof KeyboardEvent ? e.key !== 'Escape' : menu.contains(e.target as Element))) return
      menu.open = false
      if (e instanceof KeyboardEvent) menu.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  const menu = (action: () => void) => (e: MouseEvent) => {
    e.currentTarget.closest('details')?.removeAttribute('open')
    action()
  }

  return (
    <details className="menu">
      <summary aria-label="Manage"><span>Manage</span></summary>
      <div>
        {open.note && withNote && (
          <div role="group" aria-label={open.note}>
            <p>{open.note}</p>
            <button onClick={menu(() => requests.renameNote(open.course, open.note!))}>Rename note</button>
            <button className="risky" onClick={menu(() => requests.deleteNote(open.course, open.note!))}>Delete note</button>
          </div>
        )}
        <div role="group" aria-label={open.course}>
          <p>{open.course}</p>
          <button onClick={menu(() => requests.renameCourse(open.course, open.note))}>Rename course</button>
          <button className="risky" onClick={menu(() => requests.deleteCourse(open.course))}>Delete course</button>
        </div>
      </div>
    </details>
  )
}
