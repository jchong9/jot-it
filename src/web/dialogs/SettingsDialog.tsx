import { useState } from 'react'
import { look, type Look, setLook } from '../shell/theme.ts'
import { useModal } from './useModal.ts'

interface Props {
  sync: string
  onSync: () => void
  onMarkup: () => void
  onTrash: () => void
  onClose: () => void
}

const LOOKS: [Look, string][] = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]

/** What applies to the whole app, not to one note or course. */
export function SettingsDialog({ sync, onSync, onMarkup, onTrash, onClose }: Props) {
  const ref = useModal()
  const [appearance, setAppearance] = useState(look)
  const go = (action: () => void) => {
    ref.current?.close()
    onClose()
    action()
  }
  return (
    <dialog ref={ref} className="settings" onClose={onClose} aria-labelledby="settings-title">
      <h2 id="settings-title">Settings</h2>
      <ul>
        <li>
          <div><strong>Appearance</strong><p className="hint">Auto follows your device</p></div>
          <div className="modes" role="group" aria-label="Appearance">
            {LOOKS.map(([k, label]) => (
              <button key={k} aria-pressed={appearance === k} onClick={() => { setLook(k); setAppearance(k) }}>{label}</button>
            ))}
          </div>
        </li>
        <li>
          <div><strong>Markup</strong><p className="hint">The symbols that mark definitions, key points and more</p></div>
          <button className="change" onClick={() => go(onMarkup)}>Customize markup</button>
        </li>
        <li>
          <div><strong>Sync</strong><p className="hint">{sync || 'Use the same notes on your phone and computer'}</p></div>
          <button className="change" onClick={() => go(onSync)}>{sync ? 'Manage sync' : 'Set up sync'}</button>
        </li>
        <li>
          <div><strong>Deleted notes</strong><p className="hint">Restore them, or delete them permanently</p></div>
          <button className="change" onClick={() => go(onTrash)}>View deleted</button>
        </li>
      </ul>
      <div className="dialog-actions"><button className="primary" onClick={() => go(() => {})}>Done</button></div>
    </dialog>
  )
}
