import { type FormEvent, useState } from 'react'

/** The first thing you see, before there are any notes. */
export function FirstCourse({ onCreate, onSync }: { onCreate: (name: string) => Promise<void>; onSync: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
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
      </form>
    </main>
  )
}
