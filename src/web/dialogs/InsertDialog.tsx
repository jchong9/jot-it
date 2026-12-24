import { INSERTS } from '../inserts/index.ts'
import type { InsertTools } from '../inserts/insert.ts'
import { useModal } from './useModal.ts'

interface Props {
  /** Null while there is no note to insert into. */
  tools: () => InsertTools | null
  onClose: () => void
}

export function InsertDialog({ tools, onClose }: Props) {
  const ref = useModal()
  const choose = (action: (tools: InsertTools) => void) => {
    ref.current?.close() // the note can't take the cursor until this closes
    onClose()
    const ready = tools()
    if (ready) action(ready)
  }
  return (
    <dialog ref={ref} className="insert" onClose={onClose} aria-labelledby="insert-title">
      <h2 id="insert-title">Insert</h2>
      <ul>
        {INSERTS.map((insert) => (
          <li key={insert.name}>
            {insert.accept === undefined ? (
              <button onClick={() => choose(insert.run)}><strong>{insert.name}</strong> <span>{insert.detail}</span></button>
            ) : (
              <label className="file">
                <strong>{insert.name}</strong> <span>{insert.detail}</span>
                <input
                  type="file" accept={insert.accept}
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) choose((t) => insert.run(t, file)) }}
                />
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="dialog-actions"><button onClick={() => choose(() => {})}>Cancel</button></div>
    </dialog>
  )
}
