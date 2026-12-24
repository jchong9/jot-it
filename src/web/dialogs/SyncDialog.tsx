import { type FormEvent, useState } from 'react'
import type { SyncStatus } from '../data/syncer.ts'
import { useModal } from './useModal.ts'

interface Props {
  status: SyncStatus
  onConnect: (repo: string, token: string) => Promise<void>
  onSync: () => void
  onDisconnect: () => void
  onClose: () => void
}

export function SyncDialog({ status, onConnect, onSync, onDisconnect, onClose }: Props) {
  const ref = useModal()
  const [repo, setRepo] = useState(status.repo ?? '')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const connected = status.state !== 'off'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onConnect(repo, token)
      setToken('')
    } catch (problem) {
      setError((problem as Error).message)
    }
    setBusy(false)
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="sync-title">
      <form onSubmit={submit}>
        <h2 id="sync-title">Sync between devices</h2>
        {connected ? (
          <>
            <p>Connected to <strong>{status.repo}</strong>. {describe(status)}</p>
            <div className="dialog-actions">
              <button type="button" className="reset" onClick={onDisconnect}>Disconnect</button>
              <button type="button" onClick={onSync} disabled={status.state === 'syncing'}>Sync now</button>
              <button type="button" className="primary" onClick={() => ref.current?.close()}>Done</button>
            </div>
          </>
        ) : (
          <>
            <p>Your notes sync through a private GitHub repository that you own. Use the same one on every device.</p>
            <label>
              Repository
              <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/name" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            </label>
            <label>
              Access token
              <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
            </label>
            <p className="hint">Create a fine-grained token on GitHub that can reach only this repository, with “Contents: Read and write”. It’s stored on this device, so don’t connect on a shared one.</p>
            {error && <p className="problem" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" onClick={() => ref.current?.close()}>Cancel</button>
              <button className="primary" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
            </div>
          </>
        )}
      </form>
    </dialog>
  )
}

function describe({ state, message, at }: SyncStatus) {
  if (message) return message
  if (state === 'synced' && at) return `Last synced at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
  return state === 'syncing' ? 'Syncing…' : ''
}
