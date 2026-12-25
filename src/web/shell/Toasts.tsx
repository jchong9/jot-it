import type { ReactNode } from 'react'
import type { Requests } from '../state/useRequests.ts'
import { Icon } from './Icon.tsx'

interface Props { requests: Requests; /** Anything else to say there. */ children?: ReactNode }

/** Short messages that float over the page, so nothing moves. Offers to bring back what was just deleted. */
export function Toasts({ requests: { deleted, setDeleted, undoDelete }, children }: Props) {
  return (
    <div className="toasts">
      {children}
      {deleted && (
        // Stays until dismissed: on a phone there is no other way to get it back.
        <div className="toast" role="status" key={deleted.item}>
          <p>Deleted “{deleted.note ?? deleted.course}”.</p>
          <button onClick={() => void undoDelete()}>Undo</button>
          <button className="icon" aria-label="Dismiss" onClick={() => setDeleted(null)}><Icon name="close" /></button>
        </div>
      )}
    </div>
  )
}
