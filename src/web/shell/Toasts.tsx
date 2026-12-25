import { type ReactNode, useEffect } from 'react'
import type { TrashActions } from '../state/useTrash.ts'
import { Icon } from './Icon.tsx'

const SHOWN_FOR = 10_000

interface Props { trash: TrashActions; /** Anything else to say there. */ children?: ReactNode }

/** Short messages that float over the page, so nothing moves. Offers to bring back what was just deleted. */
export function Toasts({ trash: { justDeleted, setJustDeleted, undo }, children }: Props) {
  useEffect(() => {
    if (!justDeleted) return
    const timer = setTimeout(() => setJustDeleted(null), SHOWN_FOR) // it stays in Deleted notes
    return () => clearTimeout(timer)
  }, [justDeleted, setJustDeleted])
  return (
    <div className="toasts">
      {children}
      {justDeleted && (
        <div className="toast" role="status" key={justDeleted.item}>
          <p>Deleted “{justDeleted.name}”.</p>
          <button onClick={() => void undo()}>Undo</button>
          <button className="icon" aria-label="Dismiss" onClick={() => setJustDeleted(null)}><Icon name="close" /></button>
        </div>
      )}
    </div>
  )
}
