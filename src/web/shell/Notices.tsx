import type { Notebook } from '../state/useNotebook.ts'

interface Props { notebook: Notebook; onSync: () => void }

/** Anything that went wrong or needs a decision, above the page. */
export function Notices({ notebook: { open, problem, setProblem, saveState, syncStatus, settleConflict }, onSync }: Props) {
  return (
    <>
      {problem && (
        <p className="problem bar" role="alert">
          {problem} <button onClick={() => setProblem('')}>Dismiss</button>
        </p>
      )}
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
