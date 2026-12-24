import { useEffect, useState } from 'react'
import { IMAGE_TYPES } from '../../core/sync/files.ts'

/** A picture stored with the course. */
export function NoteImage({ name, alt, load }: { name: string; alt: string; load: (name: string) => Promise<Blob> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let made: string | null = null
    let gone = false
    setMissing(false)
    const type = IMAGE_TYPES[name.split('.').at(-1)!]
    load(name).then((blob) => {
      if (gone) return
      made = URL.createObjectURL(new Blob([blob], { type }))
      setUrl(made)
    }).catch(() => { if (!gone) setMissing(true) })
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [name, load])
  if (missing) return <span className="problem">Image not found: {alt || name}</span>
  return url ? <img src={url} alt={alt} /> : null
}
