import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'

/** Offers to bring back what was just deleted. */
export function UndoBar({ requests: { deleted, setDeleted, undoDelete } }: { requests: Requests }) {
  if (!deleted) return null
  return (
    <p className="notice bar" role="status">
      Deleted “{deleted.note ?? deleted.course}”. <button onClick={() => void undoDelete()}>Undo</button> <button onClick={() => setDeleted(null)}>Dismiss</button>
    </p>
  )
}

interface Props { notebook: Notebook; requests: Requests; onSync: () => void }

/** Anything that went wrong or needs a decision, above the page. */
export function Notices({ notebook: { open, problem, setProblem, saveState, syncStatus, settleConflict }, requests, onSync }: Props) {
  return (
    <>
      {problem && (
        <p className="problem bar" role="alert">
          {problem} <button onClick={() => setProblem('')}>Dismiss</button>
        </p>
      )}
      <UndoBar requests={requests} />
      {syncStatus.state === 'problem' && (
        <p className="problem bar" role="alert">
          {syncStatus.message} <button onClick={onSync}>Sync settings</button>
        </p>
      )}
      {saveState === 'conflict' && open?.note && (
        <div className="problem bar" role="alert">
          <p>This note was also changed outside this window. Which version do you want to continue with? The other is kept in the course’s .history folder.</p>
          <button onClick={() => void settleConflict('mine')}>Keep what’s here</button>
          <button onClick={() => void settleConflict('theirs')}>Use the other version</button>
        </div>
      )}
    </>
  )
}
