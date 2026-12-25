import { type FormEvent, useEffect, useState } from 'react'
import { api } from '../data/api.ts'

interface Props { onCreate: (name: string) => Promise<void>; onSync: () => void; onTrash: () => void }

/** The first thing you see, before there are any notes. */
export function FirstCourse({ onCreate, onSync, onTrash }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  /** Settings, the usual way there, isn't on this page. */
  const [anyDeleted, setAnyDeleted] = useState(false)
  useEffect(() => void api.trash().then((t) => setAnyDeleted(t.deleted.length > 0), () => {}), [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onCreate(name).catch((problem: Error) => setError(problem.message))
  }
  return (
    <main className="first">
      <form onSubmit={submit}>
        <p className="brand"><span>Jot It</span></p>
        <h1>What are you studying?</h1>
        <p>Add your first course and start writing. Notes save as you type, on this {import.meta.env.VITE_PHONE ? 'device' : 'computer'}.</p>
        <label>
          Course name
          <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError('') }} placeholder="BIO 201" maxLength={100} />
        </label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="primary">Create course</button>
        <button type="button" className="quiet-link" onClick={onSync}>Get my notes from another device</button>
        {anyDeleted && <button type="button" className="quiet-link" onClick={onTrash}>View deleted notes</button>}
      </form>
    </main>
  )
}
