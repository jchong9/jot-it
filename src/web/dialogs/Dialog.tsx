import { type FormEvent, useEffect, useState } from 'react'
import { useModal } from './useModal.ts'

export interface DialogRequest {
  title: string
  detail?: string
  /** Leave out to ask for confirmation only. */
  field?: { label: string; value: string; options?: { value: string; label: string }[] }
  action: string
  danger?: boolean
  /** Says what is wrong with a value while it is being typed. */
  check?: (value: string) => string | null
  run: (value: string) => Promise<void>
}

export function Dialog({ request, onClose }: { request: DialogRequest; onClose: () => void }) {
  const ref = useModal()
  const [value, setValue] = useState(request.field?.value ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = error || (value.trim() && value !== request.field?.value && request.check?.(value)) || ''

  useEffect(() => {
    ref.current?.querySelector('input')?.select()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (shown && shown !== error) return
    setBusy(true)
    try {
      await request.run(value)
      onClose()
    } catch (problem) {
      setError((problem as Error).message)
      setBusy(false)
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title">
      <form onSubmit={submit}>
        <h2 id="dialog-title">{request.title}</h2>
        {request.detail && <p>{request.detail}</p>}
        {request.field && (
          <label>
            {request.field.label}
            {request.field.options
              ? <select value={value} onChange={(e) => { setValue(e.target.value); setError('') }}>{request.field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              : <input value={value} onChange={(e) => { setValue(e.target.value); setError('') }} maxLength={100} aria-invalid={!!shown} aria-describedby={shown ? 'dialog-problem' : undefined} />}
          </label>
        )}
        {shown && <p id="dialog-problem" className="problem" role="alert">{shown}</p>}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className={request.danger ? 'danger' : 'primary'} disabled={busy}>{request.action}</button>
        </div>
      </form>
    </dialog>
  )
}
